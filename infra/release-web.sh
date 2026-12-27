#!/usr/bin/env bash
# shellcheck disable=SC2034  # 变量跨文件使用：本文件与 lib/web.sh
# 构建并发布静态页。任一步失败即停，可重跑。不做线上检查（由工作流接着跑 smoke.sh）。
# 用法：release-web.sh <8 位提交号>
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"
# shellcheck source=lib/web.sh
. "$(dirname "$0")/lib/web.sh"

APP_DIR="${HOME_APP_DIR:-$(cd "$(dirname "$0")/.." && pwd)/apps/home}"

build() {
  local name
  # 页面里要编进缺省的线上地址，本机开发用的覆盖值不能带进来
  for name in ${!VITE_@}; do
    case "$name" in *_ORIGIN) unset "$name" ;; esac
  done
  # 端到端测试用的假链接不能发布出去。设成空串而不是 unset：进程环境优先于 .env 文件
  export VITE_SOCIAL_FIXTURE=
  with_timeout 600 pnpm --dir "$APP_DIR" install --frozen-lockfile || die "安装依赖失败"
  with_timeout 600 pnpm --dir "$APP_DIR" build || die "构建失败"
  [ -f "$APP_DIR/dist/index.html" ] || die "构建结果缺 index.html"
  [ -n "$(ls -A "$APP_DIR/dist/assets" 2>/dev/null)" ] || die "构建结果缺 assets/"
}

main() {
  require_tag release-web.sh "$@"
  require_cmd aws pnpm
  local bucket distribution dist="$APP_DIR/dist"
  read_edge
  build

  log "上传版本 $1"
  # 入口引用的资源要先到位
  aws_cli s3 cp "$dist/assets" "s3://${bucket}/site/assets/" --recursive --cache-control "$CACHE_ASSETS" ||
    die "上传 assets/ 失败，线上入口未改"
  publish_entry_last "$dist"
  # 回滚用的副本：分发只读得到 site/。assets 一直留在 site/assets/，不用另存
  aws_cli s3 cp "$dist" "s3://${bucket}/releases/$1/" --recursive --exclude 'assets/*' \
    --cache-control "$CACHE_ENTRY" || die "保存版本 $1 失败，线上入口未改"
  publish_index "$dist"
  invalidate
  log "版本 $1 已发布"
}

main "$@"
