#!/usr/bin/env bash
# 根域名 A、AAAA 记录。在 owner 本机运行，可重复运行。
# 用法：dns.sh point-new   线上检查和手机验收通过后，把记录指向新分发
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"
# shellcheck source=lib/cf.sh
. "$(dirname "$0")/lib/cf.sh"

require_alias_on_new() {
  local aliases
  aliases="$(dist_aliases "$NEW_ID")"
  has_domain "$aliases" || die "别名 ${DOMAIN} 还不在新分发 ${NEW_ID} 上，先运行 infra/cutover.sh new"
}

point_new() {
  local a aaaa type target changed=0 attach status
  require_alias_on_new
  attach="$(edge_param AttachDomain)" || die "读不到栈 ${EDGE_STACK} 的参数"
  [ "$attach" = true ] || die "栈的 AttachDomain 是 ${attach}，先运行 infra/cutover.sh new"
  status="$(aws_cli cloudfront get-distribution --id "$NEW_ID" --query Distribution.Status --output text)" ||
    die "读不到分发 ${NEW_ID} 的状态"
  [ "$status" = Deployed ] || die "分发 ${NEW_ID} 处于 ${status}，部署完再改 DNS"
  a="$(root_target A)"
  aaaa="$(root_target AAAA)"
  for type in A AAAA; do
    if [ "$type" = A ]; then target="$a"; else target="$aaaa"; fi
    case "$target" in
      "$NEW_DOMAIN") ;;
      "$OLD_DOMAIN") changed=1 ;;
      *) die "${DOMAIN} 的 ${type} 记录指向 ${target}，既不是旧分发也不是新分发，什么都没改" ;;
    esac
  done
  if [ "$changed" = 0 ]; then
    log "两条记录已经指向新分发"
    return 0
  fi
  point_roots "$NEW_DOMAIN"
}

main() {
  [ "$# ${1:-}" = "1 point-new" ] || die "用法：dns.sh point-new"
  require_cmd aws
  read_new_distribution
  point_new
}

main "$@"
