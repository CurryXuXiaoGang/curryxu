#!/usr/bin/env bash
# 根域名 A、AAAA 记录。在 owner 本机运行，可重复运行。
# 用法：dns.sh point-new   预检通过、域名挂上分发后，把记录指向本站分发。
# 只新建没有的记录；已经指向别处的记录不覆盖，要管理员先删。
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"
# shellcheck source=lib/cf.sh
. "$(dirname "$0")/lib/cf.sh"

require_alias_on_new() {
  local aliases
  aliases="$(dist_aliases "$NEW_ID")"
  has_domain "$aliases" || die "别名 ${DOMAIN} 还不在分发 ${NEW_ID} 上，先运行 infra/edge.sh --attach-domain true"
}

die_not_alias() {
  local values
  values="$(aws_cli route53 list-resource-record-sets --hosted-zone-id "$ZONE_ID" \
    --query "ResourceRecordSets[?Name=='${DOMAIN}.' && Type=='$1'].ResourceRecords[].Value" --output text)" ||
    values="读不到"
  die "${DOMAIN} 的 $1 记录是非别名记录（值：${values}），什么都没改"
}

point_new() {
  local a aaaa type target attach status missing=()
  require_alias_on_new
  attach="$(edge_param AttachDomain)" || die "读不到栈 ${EDGE_STACK} 的参数"
  [ "$attach" = true ] || die "栈的 AttachDomain 是 ${attach}，先运行 infra/edge.sh --attach-domain true"
  status="$(aws_cli cloudfront get-distribution --id "$NEW_ID" --query Distribution.Status --output text)" ||
    die "读不到分发 ${NEW_ID} 的状态"
  [ "$status" = Deployed ] || die "分发 ${NEW_ID} 处于 ${status}，部署完再改 DNS"
  a="$(root_target A)"
  aaaa="$(root_target AAAA)"
  for type in A AAAA; do
    if [ "$type" = A ]; then target="$a"; else target="$aaaa"; fi
    case "$target" in
      "") missing+=("$type") ;;
      "$NEW_DOMAIN") ;;
      -) die_not_alias "$type" ;;
      *) die "${DOMAIN} 的 ${type} 记录指向 ${target}，不是本站分发 ${NEW_DOMAIN}，什么都没改" ;;
    esac
  done
  if [ "${#missing[@]}" -eq 0 ]; then
    log "两条记录已经指向本站分发"
    return 0
  fi
  create_roots "$NEW_DOMAIN" "${missing[@]}"
}

main() {
  [ "$# ${1:-}" = "1 point-new" ] || die "用法：dns.sh point-new"
  require_cmd aws
  read_new_distribution
  point_new
}

main "$@"
