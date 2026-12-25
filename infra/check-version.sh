#!/usr/bin/env bash
# 发布前确认：当前检出的是 main，且输入的版本就是它的提交号。回滚不用它（版本是以前的）。
# 用法：check-version.sh <8 位提交号>
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"

main() {
  require_tag check-version.sh "$@"
  require_cmd git
  local dir ref head
  dir="$(dirname "$0")"
  ref="$(git -C "$dir" symbolic-ref -q HEAD)" || die "当前不在分支上；只能从 main 发布"
  [ "$ref" = refs/heads/main ] || die "只能从 main 发布，当前是 ${ref}"
  head="$(git -C "$dir" rev-parse HEAD)"
  [ "${head:0:8}" = "$1" ] || die "版本 $1 不是 main 当前的提交 ${head:0:8}"
}

main "$@"
