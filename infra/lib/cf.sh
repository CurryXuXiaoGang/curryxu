#!/usr/bin/env bash
# shellcheck disable=SC2034  # 常量由 source 它的脚本使用
# 别名、根域名记录与旧站资源。edge.sh、cutover.sh、dns.sh、cleanup-old.sh 共用，须在 common.sh 之后 source。

DOMAIN=curryxu.com
ZONE_ID=Z08695444PTHE3MWTCGD
EDGE_STACK=curryxu-com-edge
# 切换前就有、不在任何栈里的旧站资源
OLD_DIST_ID=EDBL6ZL4AAU2D
OLD_OAC_ID=E2QFRK1Y1B6801
OLD_DOMAIN=d1swogufpdr3am.cloudfront.net
# Route 53 别名记录指向 CloudFront 时固定用它
CLOUDFRONT_ZONE_ID=Z2FDTNDATAQYW2

# 含切换前的旧分发配置（带账号号码），不能放进仓库
backup_dir() {
  printf '%s\n' "${CURRYXU_BACKUP_DIR:-$HOME/.curryxu-com-backup}"
}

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
  [ "$NEW_ID" != "$OLD_DIST_ID" ] || die "栈 ${EDGE_STACK} 的分发 ID 和旧分发相同"
}

# 打印 edge 栈现在的参数值；没有这个参数时打印 None
edge_param() {
  aws_cli cloudformation describe-stacks --stack-name "$EDGE_STACK" \
    --query "Stacks[0].Parameters[?ParameterKey=='$1'].ParameterValue | [0]" --output text
}

# 打印根域名别名记录指向的域名（不带末尾的点）。$1 是 A 或 AAAA
root_target() {
  local out
  out="$(aws_cli route53 list-resource-record-sets --hosted-zone-id "$ZONE_ID" \
    --query "ResourceRecordSets[?Name=='${DOMAIN}.' && Type=='$1'].AliasTarget.DNSName" --output text)" ||
    die "读不到 ${DOMAIN} 的 $1 记录"
  case "$out" in
    "" | None | *[[:space:]]*) die "${DOMAIN} 的 $1 记录不是唯一一条别名记录：${out:-没有}" ;;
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

_alias_change() {
  printf '{"Action":"UPSERT","ResourceRecordSet":{"Name":"%s.","Type":"%s","AliasTarget":{"HostedZoneId":"%s","DNSName":"%s.","EvaluateTargetHealth":false}}}' \
    "$DOMAIN" "$1" "$CLOUDFRONT_ZONE_ID" "$2"
}

# A、AAAA 放在同一批，不会只改一半
point_roots() {
  log "把 ${DOMAIN} 的 A、AAAA 记录指向 $1"
  change_records "$(_alias_change A "$1"),$(_alias_change AAAA "$1")"
}
