#!/usr/bin/env bash
# 发布前确认：当前检出的是远端 main 的最新提交，且输入的版本就是它的提交号。回滚不用它（版本是以前的）。
# 用法：check-version.sh <8 位提交号>
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"

main() {
  require_tag check-version.sh "$@"
  require_cmd git
  local dir ref head remote
  dir="$(dirname "$0")"
  ref="$(git -C "$dir" symbolic-ref -q HEAD)" || die "当前不在分支上；只能从 main 发布"
  [ "$ref" = refs/heads/main ] || die "只能从 main 发布，当前是 ${ref}"
  head="$(git -C "$dir" rev-parse HEAD)"
  [ "${head:0:8}" = "$1" ] || die "版本 $1 不是 main 当前的提交 ${head:0:8}"
  # 重跑旧的任务或排队期间 main 前进了，检出的仍是旧提交，只有问远端才知道
  remote="$(with_timeout 30 git -C "$dir" ls-remote origin refs/heads/main)" || die "读不到远端 main，不能确认版本是最新的"
  remote="${remote%%[[:space:]]*}"
  [ -n "$remote" ] || die "读不到远端 main，不能确认版本是最新的"
  [ "$remote" = "$head" ] || die "远端 main 已经是 ${remote:0:8}，不发布旧版本 $1；要回到旧版本请用回滚"
}

main "$@"
