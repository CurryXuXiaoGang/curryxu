#!/usr/bin/env bash
# shellcheck disable=SC2034  # 变量跨文件使用：本文件与 lib/web.sh
# 把静态页换回以前发布过的版本，不重新构建。
# 用法：rollback-web.sh <8 位提交号>
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"
# shellcheck source=lib/web.sh
. "$(dirname "$0")/lib/web.sh"

DIR=""

main() {
  require_tag rollback-web.sh "$@"
  require_cmd aws
  local bucket distribution found key="releases/$1/index.html"
  read_edge
  found="$(aws_cli s3api list-objects-v2 --bucket "$bucket" --prefix "$key" \
    --query "Contents[?Key=='${key}'].Key | [0]" --output text)" || die "查询版本 $1 失败"
  [ "$found" = "$key" ] || die "版本 $1 不存在，没有做任何改动"

  # 经本机中转而不是桶内复制：复制还要读写对象标签（CI 角色没有这个权限），
  # 关掉它又会连内容类型一起丢掉。重新上传和发布时走的是同一条路
  DIR="$(mktemp -d "${TMPDIR:-/tmp}/web.XXXXXX")" || die "建不了临时目录"
  trap 'rm -rf "$DIR"' EXIT
  aws_cli s3 cp "s3://${bucket}/releases/$1/" "$DIR" --recursive || die "取版本 $1 失败，线上未改"

  log "换回版本 $1"
  publish_entry_last "$DIR"
  publish_index "$DIR"
  invalidate
  log "静态页已回到版本 $1"
}

main "$@"
