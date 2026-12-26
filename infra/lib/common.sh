#!/usr/bin/env bash
# infra/*.sh 共用的函数，只供 source。兼容 bash 3.2。

export AWS_REGION=ap-southeast-1 AWS_DEFAULT_REGION=ap-southeast-1 AWS_PAGER=""

# 写到 stderr：调用方常用 $(...) 取函数的返回值
log() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*" >&2; }
die() {
  printf '[错误] %s\n' "$*" >&2
  exit 1
}

require_cmd() {
  local c
  for c in "$@"; do
    command -v "$c" >/dev/null 2>&1 || die "找不到命令：$c"
  done
}

# 所有脚本调 AWS 都经它，超时只在这里定
aws_cli() {
  aws "$@" --cli-connect-timeout 10 --cli-read-timeout 60
}

# 打印栈状态；栈不存在时打印 NONE
stack_status() {
  local out err errf rc=0
  errf="$(mktemp "${TMPDIR:-/tmp}/stack-status.XXXXXX")" || die "建不了临时文件"
  # stderr 单独收：CLI 成功时也可能打告警，混进来会让状态判断失配
  out="$(aws_cli cloudformation describe-stacks --stack-name "$1" \
    --query 'Stacks[0].StackStatus' --output text 2>"$errf")" || rc=$?
  err="$(cat "$errf")"
  rm -f "$errf"
  if [ "$rc" -eq 0 ]; then
    printf '%s\n' "$out"
    return 0
  fi
  case "$err" in
    *"does not exist"*) echo NONE ;;
    *) die "查询栈 $1 失败：$err" ;;
  esac
}

stack_output() {
  local out
  out="$(aws_cli cloudformation describe-stacks --stack-name "$1" \
    --query "Stacks[0].Outputs[?OutputKey=='$2'].OutputValue | [0]" --output text)" ||
    die "查询栈 $1 失败"
  # 缺键时 CLI 打印 None 且退出 0，不拦住会被当成参数值传下去
  case "$out" in
    "" | None) die "栈 $1 没有输出 $2" ;;
  esac
  printf '%s\n' "$out"
}

# 用法：cfn_deploy 栈名 模板文件 [Key=Value...]
# 参数要传全：cloudformation deploy 对没传的参数沿用旧值，改模板默认值不生效。
cfn_deploy() {
  local stack="$1" template="$2"
  shift 2
  [ $# -eq 0 ] || set -- --parameter-overrides "$@"
  aws_cli cloudformation deploy \
    --stack-name "$stack" \
    --template-file "$template" \
    --capabilities CAPABILITY_NAMED_IAM \
    --no-fail-on-empty-changeset \
    --tags Project=curryxu-com \
    "$@"
}

# 用法：require_tag 用法行 参数…：只收一个 8 位提交号
require_tag() {
  local usage="$1"
  shift
  [[ $# -eq 1 && $1 =~ ^[0-9a-f]{8}$ ]] || die "用法：$usage <8 位提交号>"
}

# docker、pnpm 自己没有总超时。macOS 默认没有 timeout 命令，本机运行时由人看着
with_timeout() {
  if command -v timeout >/dev/null 2>&1; then
    timeout "$@"
  else
    shift
    "$@"
  fi
}

# 部署前让栈回到能更新的状态。首次创建失败的栈只能删掉重建
prepare_stack() {
  local status
  status="$(stack_status "$1")"
  case "$status" in
    ROLLBACK_FAILED | DELETE_FAILED)
      die "栈 $1 处于 ${status}，不能更新。先用 describe-stack-events 查清原因，再删掉该栈"
      ;;
    UPDATE_ROLLBACK_FAILED)
      die "栈 $1 处于 ${status}。先查清原因，再在本机执行 aws cloudformation continue-update-rollback --stack-name $1"
      ;;
    REVIEW_IN_PROGRESS) ;;
    *_IN_PROGRESS) die "栈 $1 处于 ${status}，等它结束再运行" ;;
    ROLLBACK_COMPLETE)
      log "删除首次创建失败的栈 $1"
      aws_cli cloudformation delete-stack --stack-name "$1"
      aws_cli cloudformation wait stack-delete-complete --stack-name "$1"
      ;;
  esac
}
