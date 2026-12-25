#!/usr/bin/env bash
# 部署 curryxu-com-base。它改共用 ALB，所以部署前后比对监听器，原有的东西一项都不能变。
# 无参数，可重复运行。
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"

STACK=curryxu-com-base
SHARED_STACK=mysecretary-base
INFRA_DIR="$(cd "$(dirname "$0")" && pwd)"
TAB="$(printf '\t')"

# 本站两条规则的 ARN；栈不存在时为空
own_rules() {
  [ "$1" != NONE ] || return 0
  aws_cli cloudformation describe-stack-resources --stack-name "$STACK" \
    --query "StackResources[?ResourceType=='AWS::ElasticLoadBalancingV2::ListenerRule'].PhysicalResourceId" \
    --output text
}

default_actions() {
  aws_cli elbv2 describe-listeners --listener-arns "$1" \
    --query 'Listeners[0].DefaultActions' --output json
}

# 每行一条非默认规则：优先级、ARN、条件、动作。条件里有回源密钥，只进变量，不打印
listener_rules() {
  aws_cli elbv2 describe-rules --listener-arn "$1" \
    --query "Rules[?Priority!='default'].[Priority,RuleArn,to_string(Conditions),to_string(Actions)]" \
    --output text
}

listener_certs() {
  aws_cli elbv2 describe-listener-certificates --listener-arn "$1" \
    --query 'Certificates[].[CertificateArn,IsDefault]' --output text
}

others() {
  printf '%s\n' "$1" | awk -F '\t' '$1 != "110" && $1 != "111"' | sort
}

line_count() {
  printf '%s\n' "$1" | awk 'NF {n++} END {print n + 0}'
}

# 110、111 要么空着，要么是本站栈自己的
check_priorities() {
  local rules="$1" owned="$2" priority arn rest
  while IFS="$TAB" read -r priority arn rest; do
    case "$priority" in
      110 | 111) ;;
      *) continue ;;
    esac
    case " $(printf '%s' "$owned" | tr '\n\t' '  ') " in
      *" $arn "*) ;;
      *) die "优先级 ${priority} 被别的规则占用：${arn}。先查清是谁加的，没有做任何改动。" ;;
    esac
  done <<<"$rules"
}

rollback_hint() {
  local arn
  log "本站栈已部署但监听器与部署前不符。回退：删掉本站的两条规则"
  for arn in $(own_rules deployed); do
    log "  aws elbv2 delete-rule --rule-arn ${arn}"
  done
}

fail_compare() {
  rollback_hint
  die "$1"
}

check_health() {
  local url code failed=""
  for url in https://mysecretary.curryxu.com/health https://blog.curryxu.com/healthz; do
    code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "$url")" || code="连不上"
    log "${url} ${code}"
    [ "$code" = 200 ] || failed="${failed} ${url}（${code}）"
  done
  [ -z "$failed" ] || die "部署后健康检查不是 200：${failed}"
}

main() {
  [ $# -eq 0 ] || die "不接受参数"
  require_cmd aws curl

  local listener alb_sg db_sg db_host db_secret ses_arn topic cluster email
  listener="$(stack_output "$SHARED_STACK" HttpsListenerArn)"
  alb_sg="$(stack_output "$SHARED_STACK" AlbSecurityGroupId)"
  db_sg="$(stack_output "$SHARED_STACK" DbSecurityGroupId)"
  db_host="$(stack_output "$SHARED_STACK" DbEndpoint)"
  db_secret="$(stack_output "$SHARED_STACK" CurryxuDbSecretArn)"
  ses_arn="$(stack_output "$SHARED_STACK" SesIdentityArn)"
  topic="$(stack_output "$SHARED_STACK" AlertTopicArn)"
  cluster="$(stack_output "$SHARED_STACK" ClusterName)"

  # 预算邮件发给秘书告警的同一个收件人
  email="$(aws_cli cloudformation describe-stacks --stack-name "$SHARED_STACK" \
    --query "Stacks[0].Parameters[?ParameterKey=='BudgetEmail'].ParameterValue | [0]" --output text)"
  case "$email" in
    "" | None) die "栈 ${SHARED_STACK} 没有参数 BudgetEmail" ;;
  esac

  local auth_arn auth_version
  auth_arn="$(aws_cli secretsmanager describe-secret --secret-id curryxu-com/auth \
    --query ARN --output text)" || die "读不到密钥 curryxu-com/auth；首次部署先运行 infra/secrets.sh init"
  auth_version="$(aws_cli secretsmanager list-secret-version-ids --secret-id curryxu-com/auth \
    --query "Versions[?contains(VersionStages,'AWSCURRENT')].VersionId | [0]" --output text)"
  case "$auth_version" in
    "" | None) die "密钥 curryxu-com/auth 没有当前版本" ;;
  esac

  local alb_arn alb_line vpc subnets
  alb_arn="$(aws_cli elbv2 describe-listeners --listener-arns "$listener" \
    --query 'Listeners[0].LoadBalancerArn' --output text)"
  alb_line="$(aws_cli elbv2 describe-load-balancers --load-balancer-arns "$alb_arn" \
    --query "LoadBalancers[0].[VpcId,join(',',AvailabilityZones[].SubnetId)]" --output text)"
  IFS="$TAB" read -r vpc subnets <<<"$alb_line"

  local status owned
  status="$(stack_status "$STACK")"
  if [ "$status" = ROLLBACK_COMPLETE ]; then
    # 首次创建失败的栈不能更新，只能删掉重建
    log "删除首次创建失败的栈 ${STACK}"
    aws_cli cloudformation delete-stack --stack-name "$STACK"
    aws_cli cloudformation wait stack-delete-complete --stack-name "$STACK"
    status=NONE
  fi
  owned="$(own_rules "$status")"

  local actions_before rules_before certs_before
  actions_before="$(default_actions "$listener")"
  rules_before="$(listener_rules "$listener")"
  certs_before="$(listener_certs "$listener")"
  check_priorities "$rules_before" "$owned"

  log "部署栈 ${STACK}"
  cfn_deploy "$STACK" "$INFRA_DIR/cfn/base.yaml" \
    "DomainName=curryxu.com" \
    "VpcId=${vpc}" \
    "SubnetIds=${subnets}" \
    "ListenerArn=${listener}" \
    "AlbSecurityGroupId=${alb_sg}" \
    "AlbFullName=${alb_arn#*:loadbalancer/}" \
    "ClusterName=${cluster}" \
    "DbHost=${db_host}" \
    "DbSecurityGroupId=${db_sg}" \
    "DbSecretArn=${db_secret}" \
    "AuthSecretArn=${auth_arn}" \
    "AuthSecretVersionId=${auth_version}" \
    "SesIdentityArn=${ses_arn}" \
    "AlertTopicArn=${topic}" \
    "MonthlyBudgetUsd=20" \
    "BudgetEmail=${email}"

  local actions_after rules_after certs_after line added
  actions_after="$(default_actions "$listener")"
  rules_after="$(listener_rules "$listener")"
  certs_after="$(listener_certs "$listener")"

  [ "$actions_before" = "$actions_after" ] || fail_compare "监听器默认动作变了"
  [ "$(others "$rules_before")" = "$(others "$rules_after")" ] || fail_compare "本站以外的监听器规则变了"
  for line in 110 111; do
    printf '%s\n' "$rules_after" | grep -q "^${line}${TAB}" || fail_compare "部署后没有优先级 ${line} 的规则"
  done
  while IFS= read -r line; do
    printf '%s\n' "$certs_after" | grep -qxF -- "$line" || fail_compare "监听器原有的证书少了：${line}"
  done <<<"$certs_before"
  # 首次部署多 1 张本站证书，重跑不变
  added=1
  [ -z "$owned" ] || added=0
  [ "$(line_count "$certs_after")" -eq $(($(line_count "$certs_before") + added)) ] ||
    fail_compare "监听器证书数量不对：应当只多 ${added} 张"

  check_health
  log "栈 ${STACK} 部署完成，监听器原有项未变"
}

main "$@"
