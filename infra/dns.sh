#!/usr/bin/env bash
# 根域名 A、AAAA 记录。在 owner 本机运行，可重复运行。
# 用法：dns.sh point-new   线上检查和手机验收通过后，把记录指向新分发
#       dns.sh import      观察期过后，把这两条记录收进 curryxu-com-edge 栈
# import 未经验证：get-template-summary 列出的标识符是 Name,HostedZoneId,Type,SetIdentifier，清单没给
# SetIdentifier（这两条记录没有），实际是否接受没试过。先在一条临时记录上试过再对根域名做；
# 不做的话两条记录一直留在栈外，站点不受影响。
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"
# shellcheck source=lib/cf.sh
. "$(dirname "$0")/lib/cf.sh"

INFRA_DIR="$(cd "$(dirname "$0")" && pwd)"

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

import_records() {
  local type target status manage attach name changes action id count=0 key reason
  local -a params=()
  require_alias_on_new
  for type in A AAAA; do
    target="$(root_target "$type")"
    [ "$target" = "$NEW_DOMAIN" ] ||
      die "${DOMAIN} 的 ${type} 记录指向 ${target}，不是新分发。先运行 infra/dns.sh point-new"
  done
  status="$(stack_status "$EDGE_STACK")"
  case "$status" in
    CREATE_COMPLETE | UPDATE_COMPLETE | UPDATE_ROLLBACK_COMPLETE | IMPORT_COMPLETE | IMPORT_ROLLBACK_COMPLETE) ;;
    *) die "栈 ${EDGE_STACK} 处于 ${status}，不能导入" ;;
  esac
  attach="$(edge_param AttachDomain)" || die "读不到栈 ${EDGE_STACK} 的参数"
  [ "$attach" = true ] || die "栈的 AttachDomain 是 ${attach}，先运行 infra/cutover.sh new"
  manage="$(edge_param ManageDnsRecords)" || die "读不到栈 ${EDGE_STACK} 的参数"
  case "$manage" in
    true)
      log "栈已经管着这两条记录"
      return 0
      ;;
    false) ;;
    *) die "线上的栈没有 ManageDnsRecords 参数，先运行 infra/edge.sh" ;;
  esac

  for key in AlbDnsName AuthSecretArn AuthSecretVersionId CertificateArn AttachDomain HostedZoneId; do
    params+=("ParameterKey=${key},UsePreviousValue=true")
  done
  params+=("ParameterKey=ManageDnsRecords,ParameterValue=true")
  log "注意：RecordSet 的导入标识符未验证。应当先在一条临时记录上试过导入；没试过的话下面的导入可能失败；失败时记录不动、仍在栈外，站点不受影响"
  name="dns-import-$(date +%s)"
  # 导入不允许同时改别的资源；本地模板和线上不一致时这里会被拒绝，先跑一次 edge.sh
  aws_cli cloudformation create-change-set --stack-name "$EDGE_STACK" --change-set-name "$name" \
    --change-set-type IMPORT --resources-to-import "file://$INFRA_DIR/cfn/dns-import.json" \
    --template-body "file://$INFRA_DIR/cfn/edge.yaml" --parameters "${params[@]}" >/dev/null ||
    die "建导入变更集失败"
  if ! aws_cli cloudformation wait change-set-create-complete --stack-name "$EDGE_STACK" --change-set-name "$name"; then
    reason="$(aws_cli cloudformation describe-change-set --stack-name "$EDGE_STACK" --change-set-name "$name" \
      --query '[Status, StatusReason]' --output text)" || reason="读不到原因"
    aws_cli cloudformation delete-change-set --stack-name "$EDGE_STACK" --change-set-name "$name" ||
      log "变更集 ${name} 没删掉，手工删"
    die "变更集没建成，记录没有动：${reason}"
  fi
  changes="$(aws_cli cloudformation describe-change-set --stack-name "$EDGE_STACK" --change-set-name "$name" \
    --query 'Changes[].ResourceChange.[Action,LogicalResourceId]' --output text)" || die "读不到变更集 ${name}"
  while read -r action id; do
    case "$action $id" in
      "Import RootRecordA" | "Import RootRecordAAAA") count=$((count + 1)) ;;
      *) count=-100 ;;
    esac
  done <<<"$changes"
  if [ "$count" != 2 ]; then
    aws_cli cloudformation delete-change-set --stack-name "$EDGE_STACK" --change-set-name "$name"
    die "变更集里不是恰好两条记录的导入，已删掉：${changes}"
  fi
  aws_cli cloudformation execute-change-set --stack-name "$EDGE_STACK" --change-set-name "$name"
  aws_cli cloudformation wait stack-import-complete --stack-name "$EDGE_STACK" ||
    die "导入没有成功，用 describe-stack-events 看原因"
  log "两条记录已收进栈 ${EDGE_STACK}（删栈或移出栈都保留记录）"
}

main() {
  case "$# ${1:-}" in
    "1 point-new" | "1 import") ;;
    *) die "用法：dns.sh point-new|import" ;;
  esac
  require_cmd aws
  read_new_distribution
  case "$1" in
    point-new) point_new ;;
    import) import_records ;;
  esac
}

main "$@"
