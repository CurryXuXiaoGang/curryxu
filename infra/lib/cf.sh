#!/usr/bin/env bash
# shellcheck disable=SC2034  # 常量由 source 它的脚本使用
# 别名与根域名记录。edge.sh、dns.sh 共用，须在 common.sh 之后 source。

DOMAIN=curryxu.com
ZONE_ID=Z08695444PTHE3MWTCGD
EDGE_STACK=curryxu-com-edge
# Route 53 别名记录指向 CloudFront 时固定用它
CLOUDFRONT_ZONE_ID=Z2FDTNDATAQYW2

# 打印分发上的别名，空格分隔；没有时打印 None
dist_aliases() {
  local out
  out="$(aws_cli cloudfront get-distribution-config --id "$1" \
    --query 'DistributionConfig.Aliases.Items' --output text)" ||
    die "读不到分发 $1 的别名"
  printf '%s\n' "${out//$'\t'/ }"
}

has_domain() {
  case " $1 " in *" $DOMAIN "*) return 0 ;; esac
  return 1
}

# 设 NEW_ID、NEW_DOMAIN
read_new_distribution() {
  NEW_ID="$(stack_output "$EDGE_STACK" DistributionId)"
  NEW_DOMAIN="$(stack_output "$EDGE_STACK" DistributionDomainName)"
}

# 打印 edge 栈现在的参数值；没有这个参数时打印 None
edge_param() {
  aws_cli cloudformation describe-stacks --stack-name "$EDGE_STACK" \
    --query "Stacks[0].Parameters[?ParameterKey=='$1'].ParameterValue | [0]" --output text
}

# 打印根域名记录的指向。$1 是 A 或 AAAA。
# 没有记录打印空；别名记录打印目标域名（不带末尾的点）；非别名记录打印 -
root_target() {
  local out
  # 外面套一层列表：直接取 .AliasTarget.DNSName 会丢掉非别名记录，看起来像没有记录
  out="$(aws_cli route53 list-resource-record-sets --hosted-zone-id "$ZONE_ID" \
    --query "ResourceRecordSets[?Name=='${DOMAIN}.' && Type=='$1'].[AliasTarget.DNSName || '-']" --output text)" ||
    die "读不到 ${DOMAIN} 的 $1 记录"
  case "$out" in
    None | *[[:space:]]*) die "${DOMAIN} 的 $1 记录不是唯一一条：${out}" ;;
  esac
  printf '%s\n' "${out%.}"
}

change_records() {
  local id
  id="$(aws_cli route53 change-resource-record-sets --hosted-zone-id "$ZONE_ID" \
    --change-batch "{\"Changes\":[$1]}" --query ChangeInfo.Id --output text)" || die "改 DNS 记录失败"
  aws_cli route53 wait resource-record-sets-changed --id "$id" ||
    die "DNS 改动已提交，但没等到生效（${id}），确认后重跑"
}

_alias_create() {
  printf '{"Action":"CREATE","ResourceRecordSet":{"Name":"%s.","Type":"%s","AliasTarget":{"HostedZoneId":"%s","DNSName":"%s.","EvaluateTargetHealth":false}}}' \
    "$DOMAIN" "$1" "$CLOUDFRONT_ZONE_ID" "$2"
}

# 参数：目标域名、要新建的记录类型（A、AAAA）。放在同一批，不会只写一半。
# 用 CREATE：查过之后被别处建出来的记录不会被盖掉，整批失败
create_roots() {
  local target="$1" type changes="" types=""
  shift
  for type in "$@"; do
    changes="${changes:+$changes,}$(_alias_create "$type" "$target")"
    types="${types:+${types}、}$type"
  done
  log "把 ${DOMAIN} 的 ${types} 记录指向 $target"
  change_records "$changes"
}
