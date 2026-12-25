#!/usr/bin/env bash
# 部署 curryxu-com-edge（静态桶与 CloudFront 分发）。可重复运行；更换回源密钥时 secrets.sh 会无参数调用它。
# 用法：edge.sh [--attach-domain true|false]
# 不带参数时沿用线上栈的值，栈不存在时 false。
# ManageDnsRecords 只由 dns.sh import 打开；这里沿用线上值，按 false 部署时放开记录。
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"
# shellcheck source=lib/cf.sh
. "$(dirname "$0")/lib/cf.sh"

STACK="$EDGE_STACK"
INFRA_DIR="$(cd "$(dirname "$0")" && pwd)"

main() {
  local attach=""
  case "$# ${1:-} ${2:-}" in
    "0  ") ;;
    "2 --attach-domain true" | "2 --attach-domain false") attach="$2" ;;
    *) die "用法：edge.sh [--attach-domain true|false]" ;;
  esac
  require_cmd aws

  local listener alb_arn alb_dns auth_arn auth_version certs
  listener="$(stack_output mysecretary-base HttpsListenerArn)"
  alb_arn="$(aws_cli elbv2 describe-listeners --listener-arns "$listener" \
    --query 'Listeners[0].LoadBalancerArn' --output text)"
  alb_dns="$(aws_cli elbv2 describe-load-balancers --load-balancer-arns "$alb_arn" \
    --query 'LoadBalancers[0].DNSName' --output text)"
  auth_arn="$(stack_output curryxu-com-base AuthSecretArn)"
  # 动态引用带版本 ID：密钥值变了，栈才会更新
  auth_version="$(aws_cli secretsmanager list-secret-version-ids --secret-id curryxu-com/auth \
    --query "Versions[?contains(VersionStages,'AWSCURRENT')].VersionId | [0]" --output text)"
  case "$auth_version" in
    "" | None) die "密钥 curryxu-com/auth 没有当前版本" ;;
  esac
  # CloudFront 只认 us-east-1 的证书；命令行的 --region 优先于 common.sh 设的区域
  certs="$(aws_cli acm list-certificates --region us-east-1 --certificate-statuses ISSUED \
    --query "CertificateSummaryList[?DomainName=='curryxu.com'].CertificateArn" --output text)"
  # shellcheck disable=SC2086  # 按空白拆开数个数
  set -- $certs
  [ $# -eq 1 ] && [ "$1" != None ] ||
    die "us-east-1 里域名为 curryxu.com 的已签发证书应当恰好一张，实际：${certs:-没有}"
  certs="$1"

  local status
  status="$(stack_status "$STACK")"
  case "$status" in
    ROLLBACK_FAILED | DELETE_FAILED)
      die "栈 ${STACK} 处于 ${status}，不能更新。先用 describe-stack-events 查清原因，再删掉该栈"
      ;;
    UPDATE_ROLLBACK_FAILED)
      die "栈 ${STACK} 处于 ${status}。先查清原因，再执行 aws cloudformation continue-update-rollback --stack-name ${STACK}"
      ;;
    REVIEW_IN_PROGRESS) status=NONE ;;
    *_IN_PROGRESS) die "栈 ${STACK} 处于 ${status}，等它结束再运行" ;;
  esac
  if [ "$status" = ROLLBACK_COMPLETE ]; then
    # 首次创建失败的栈不能更新，只能删掉重建
    log "删除首次创建失败的栈 ${STACK}"
    aws_cli cloudformation delete-stack --stack-name "$STACK"
    aws_cli cloudformation wait stack-delete-complete --stack-name "$STACK"
    status=NONE
  fi

  if [ -z "$attach" ]; then
    if [ "$status" = NONE ]; then
      attach=false
    else
      attach="$(edge_param AttachDomain)"
      # 猜错会把线上域名摘掉
      case "$attach" in
        true | false) ;;
        *) die "读不出栈 ${STACK} 现在的 AttachDomain，请用 --attach-domain 指定" ;;
      esac
    fi
  fi

  # 切换时别名先移、栈后更新，栈参数会落后于分发；按 false 部署会把线上域名摘掉
  if [ "$attach" = false ] && [ "$status" != NONE ]; then
    local id aliases
    id="$(stack_output "$STACK" DistributionId)"
    aliases="$(aws_cli cloudfront get-distribution-config --id "$id" \
      --query 'DistributionConfig.Aliases.Items' --output text)" ||
      die "读不到分发 ${id} 的别名，不能确认按 AttachDomain=false 部署是安全的"
    case " ${aliases//$'\t'/ } " in
      *" curryxu.com "*)
        die "分发 ${id} 上现在有别名 curryxu.com，没有部署。切换之后请运行 infra/edge.sh --attach-domain true；要回退请先把别名移回旧分发，再按 false 部署"
        ;;
    esac
  fi

  local manage=false
  if [ "$status" != NONE ]; then
    manage="$(edge_param ManageDnsRecords)" || die "读不到栈 ${STACK} 的 ManageDnsRecords"
    case "$manage" in
      true | false) ;;
      None) manage=false ;;
      *) die "读不出栈 ${STACK} 现在的 ManageDnsRecords：${manage}" ;;
    esac
  fi
  # 回退后记录要留在区里但移出栈（Retain）；留在栈里的话，下次切换时 CloudFormation 的动作和线上记录对不上
  if [ "$attach" = false ] && [ "$manage" = true ]; then
    log "按 AttachDomain=false 部署：根域名记录移出栈，记录本身保留"
    manage=false
  fi

  log "部署栈 ${STACK}（AttachDomain=${attach}）"
  cfn_deploy "$STACK" "$INFRA_DIR/cfn/edge.yaml" \
    "AlbDnsName=${alb_dns}" \
    "AuthSecretArn=${auth_arn}" \
    "AuthSecretVersionId=${auth_version}" \
    "CertificateArn=${certs}" \
    "AttachDomain=${attach}" \
    "HostedZoneId=${ZONE_ID}" \
    "ManageDnsRecords=${manage}" || die "部署失败，原因见 describe-stack-events"

  local domain
  domain="$(stack_output "$STACK" DistributionDomainName)"
  log "栈 ${STACK} 部署完成：https://${domain}"
}

main "$@"
