#!/usr/bin/env bash
# design.md「演练清单」R1–R6，外加 R7（秘书新栈的步 6–10）。要管理员身份；运行前必须得到 owner 当面同意。
# 用法：
#   rehearse.sh run [R1 … R7]   不带编号跑 R1–R6，同时跑；R7 要单独点名
#   rehearse.sh cleanup         按本地记录删掉建过的东西，可重复运行
# 时间（估计，没有实跑过）：R1、R2、R5、R6 各约 5 分钟；R3 约 10 分钟；R4 约 10 分钟（证书签发慢时更久）。
# R1–R6 实跑约 12 分钟，清理约 10 分钟。R7 估计 15 分钟，清理另计。
set -euo pipefail

REHEARSAL_DIR="$(cd "$(dirname "$0")" && pwd)"
# 要在 source common.sh（它会改写区域变量）之前记下调用方的区域
REHEARSAL_CALLER_REGION="${AWS_REGION:-${AWS_DEFAULT_REGION:-}}"
# shellcheck source=../../../../infra/lib/common.sh
. "$REHEARSAL_DIR/../../../../infra/lib/common.sh"
# shellcheck source=lib.sh
. "$REHEARSAL_DIR/lib.sh"
# shellcheck source=cases.sh
. "$REHEARSAL_DIR/cases.sh"
# shellcheck source=r7.sh
. "$REHEARSAL_DIR/r7.sh"

RUN_PIDS=""

# 各项在各自的进程组里，整组停掉，连正在等的 aws 一起
stop_run() {
  trap '' INT TERM HUP
  local pid
  for pid in $RUN_PIDS; do
    kill -TERM -- "-$pid" 2>/dev/null || true
  done
  wait || true
  echo "已停下。建过的东西还在，运行：$0 cleanup" || true
  exit 130
}

run() {
  [ $# -gt 0 ] || set -- R1 R2 R3 R4 R5 R6
  local case_id ids="$*"
  for case_id in "$@"; do
    case "$case_id" in
      R[1-7]) ;;
      *) die "没有这一项：$case_id" ;;
    esac
  done
  preflight
  mkdir -p "$WORK"
  RUN_ID="${REHEARSAL_RUN_ID:-$(date +%m%d%H%M%S)}"
  RESULTS="$STATE_DIR/results-$RUN_ID.tsv"
  : >"$RESULTS"
  trap stop_run INT TERM HUP
  set -m # 让每个后台项单独成组
  for case_id in "$@"; do
    (
      set -euo pipefail
      CURRENT="$(printf '%s' "$case_id" | tr R r)"
      "case_$CURRENT"
    ) </dev/null >"$WORK/$case_id-$RUN_ID.log" 2>&1 &
    RUN_PIDS="$RUN_PIDS $!"
  done
  set +m
  local pid failed=0
  # shellcheck disable=SC2086
  set -- $RUN_PIDS
  for case_id in $ids; do
    pid="$1"
    shift
    if ! wait "$pid"; then
      printf '%s\t不过\t中途停下，见日志\n' "$(printf '%s' "$case_id" | tr R r)" >>"$RESULTS"
    fi
    printf '\n===== %s =====\n' "$case_id"
    cat "$WORK/$case_id-$RUN_ID.log"
  done
  printf '\n===== 汇总 =====\n'
  for case_id in $ids; do
    local key verdict=通过
    key="$(printf '%s' "$case_id" | tr R r)"
    if ! grep -q "^$key$TAB" "$RESULTS" || grep -q "^$key${TAB}不过" "$RESULTS"; then
      verdict=不过
      failed=1
    fi
    printf '%s %s\n' "$case_id" "$verdict"
  done
  echo "临时资源还在。看完结果运行：$0 cleanup"
  return "$failed"
}

main() {
  require_cmd aws curl openssl awk perl
  local cmd="${1:-}"
  [ $# -gt 0 ] && shift
  case "$cmd" in
    run) run "$@" ;;
    cleanup) cleanup ;;
    *) die "用法：rehearse.sh run [R1 … R7] | cleanup" ;;
  esac
}

main "$@"
