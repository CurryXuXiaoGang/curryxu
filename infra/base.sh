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
  done < <(printf '%s\n' "$rules")
}

# 删整个栈是唯一能让 CloudFormation 重建规则的办法：模板没变时重跑是空变更集
recreate_hint() {
  printf '%s' "aws cloudformation delete-stack --stack-name ${STACK}，等删完再运行 infra/base.sh（curryxu-com-app 已部署时先按手册的拆除顺序删它；ECR 仓库里的镜像会一起删掉）"
}

# 参数是部署前本站已有的规则；空表示首次部署
rollback_hint() {
  if [ -z "$1" ]; then
    log "首次部署，回退请删整个栈（不要手工删规则）：$(recreate_hint)"
  else
    # 站点可能在用：删掉 111 会让 curryxu.com 落到默认动作（步 7 之后是固定 404）
    log "不要删本站的规则或栈。请先查清差异：aws elbv2 describe-rules --listener-arn $2"
    log "以及 aws cloudformation describe-stack-events --stack-name ${STACK}"
  fi
}

# 部署失败也要比对：回滚不一定把监听器还原干净。返回第一处不符
compare_listener() {
  local line
  [ "$actions_before" = "$actions_after" ] || { echo "监听器默认动作变了"; return; }
  [ "$(others "$rules_before")" = "$(others "$rules_after")" ] || { echo "本站以外的监听器规则变了"; return; }
  while IFS= read -r line; do
    printf '%s\n' "$certs_after" | grep -qxF -- "$line" || { echo "监听器原有的证书少了：${line}"; return; }
  done < <(printf '%s\n' "$certs_before")
}

has_priority() {
  printf '%s\n' "$1" | grep -q "^$2${TAB}"
}

# 两个密钥只在内存里比较；经管道交给 python，不用会落临时文件的 here-string
alt_differs() {
  local secret out
  secret="$(aws_cli secretsmanager get-secret-value --secret-id curryxu-com/auth --version-id "$1" \
    --query SecretString --output text)" || die "读不到密钥 curryxu-com/auth"
  out="$(printf '%s' "$secret" | python3 -I -c '
import json, sys
d = json.load(sys.stdin)
send, alt = d["ORIGIN_SEND"], d["ORIGIN_ALT"]
assert send and alt
print("true" if send != alt else "false")
' 2>/dev/null)" || die "密钥 curryxu-com/auth 里读不出 ORIGIN_SEND、ORIGIN_ALT"
  printf '%s\n' "$out"
}

# 每行一个别站目标组的 ARN：默认动作与本站以外的规则转发到的。
# 只取 ARN，规则里别的内容不外传
other_target_groups() {
  { printf '%s\n' "$1"; others "$2"; } |
    grep -oE 'arn:[^"\\[:space:]]+:targetgroup/[^"\\[:space:]]+' | sort -u
}

healthy_count() {
  aws_cli elbv2 describe-target-health --target-group-arn "$1" \
    --query "length(TargetHealthDescriptions[?TargetHealth.State=='healthy'])" --output text
}

target_group_name() {
  local name="${1#*:targetgroup/}"
  printf '%s\n' "${name%/*}"
}

# 经 AWS 接口看秘书和博客是否正常：owner 的电脑访问不了 *.curryxu.com。
# 参数：尝试次数、每行「ARN 至少要有的健康实例数」。打印每行「ARN 现在的健康实例数」
check_targets() {
  local arn need name count try failed=""
  while read -r arn need; do
    name="$(target_group_name "$arn")"
    try=1
    while :; do
      count="$(healthy_count "$arn")" || die "查不到目标组 ${name} 的健康状态"
      [[ $count =~ ^[0-9]+$ ]] || die "目标组 ${name} 的健康实例数读不懂：${count}"
      log "目标组 ${name} 健康实例 ${count}"
      [ "$count" -lt "$need" ] && [ "$try" -lt "$1" ] || break
      try=$((try + 1))
      sleep "${BASE_HEALTH_RETRY_DELAY:-10}"
    done
    [ "$count" -ge "$need" ] || failed="${failed} ${name}（${count} 个，至少要 ${need} 个）"
    printf '%s %s\n' "$arn" "$count"
  done < <(printf '%s\n' "$2")
  [ -z "$failed" ] || die "目标组健康实例不够：${failed}"
}

main() {
  [ $# -eq 0 ] || die "不接受参数"
  require_cmd aws python3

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

  local origin_alt_differs
  origin_alt_differs="$(alt_differs "$auth_version")"

  local alb_arn alb_line vpc subnets
  alb_arn="$(aws_cli elbv2 describe-listeners --listener-arns "$listener" \
    --query 'Listeners[0].LoadBalancerArn' --output text)"
  alb_line="$(aws_cli elbv2 describe-load-balancers --load-balancer-arns "$alb_arn" \
    --query "LoadBalancers[0].[VpcId,join(',',AvailabilityZones[].SubnetId)]" --output text)"
  IFS="$TAB" read -r vpc subnets <<<"$alb_line"

  local status owned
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
  local rebuild=0
  if [ "$status" = ROLLBACK_COMPLETE ]; then
    rebuild=1
    status=NONE
  fi
  owned="$(own_rules "$status")"

  local actions_before rules_before certs_before
  actions_before="$(default_actions "$listener")"
  rules_before="$(listener_rules "$listener")"
  certs_before="$(listener_certs "$listener")"
  check_priorities "$rules_before" "$owned"
  local line
  if [ "$status" != NONE ]; then
    for line in 110 111; do
      has_priority "$rules_before" "$line" ||
        die "栈 ${STACK} 还在，但优先级 ${line} 的规则不见了，直接重跑不会重建。恢复：$(recreate_hint)"
    done
  fi

  # 任何改动之前：秘书和博客本来就不健康时，部署后分不清是谁弄坏的
  local groups targets_before
  groups="$(other_target_groups "$actions_before" "$rules_before")" ||
    die "监听器上认不出秘书和博客的目标组，没有做任何改动"
  targets_before="$(check_targets 1 "$(printf '%s\n' "$groups" | sed 's/$/ 1/')")"

  if [ "$rebuild" = 1 ]; then
    # 首次创建失败的栈不能更新，只能删掉重建
    log "删除首次创建失败的栈 ${STACK}"
    aws_cli cloudformation delete-stack --stack-name "$STACK"
    aws_cli cloudformation wait stack-delete-complete --stack-name "$STACK"
  fi

  log "部署栈 ${STACK}"
  local deploy_rc=0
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
    "DbInstanceId=${db_host%%.*}" \
    "MonthlyBudgetUsd=20" \
    "BudgetEmail=${email}" \
    "OriginAltDiffers=${origin_alt_differs}" || deploy_rc=$?

  local actions_after rules_after certs_after diff added
  actions_after="$(default_actions "$listener")"
  rules_after="$(listener_rules "$listener")"
  certs_after="$(listener_certs "$listener")"

  diff="$(compare_listener)"
  if [ "$deploy_rc" -ne 0 ]; then
    # 重跑时本站原有的两条规则也算「原有项」
    if [ -z "$diff" ] && [ -n "$owned" ]; then
      for line in 110 111; do
        has_priority "$rules_after" "$line" || diff="本站原有的优先级 ${line} 规则不见了"
      done
    fi
    [ -z "$diff" ] || { rollback_hint "$owned" "$listener"; die "部署失败（退出码 ${deploy_rc}），而且${diff}"; }
    die "部署失败（退出码 ${deploy_rc}），监听器原有项未变。原因见 describe-stack-events"
  fi
  # 首次部署多 1 张本站证书，重跑不变
  added=1
  [ -z "$owned" ] || added=0
  if [ -z "$diff" ]; then
    if ! has_priority "$rules_after" 110 || ! has_priority "$rules_after" 111; then
      diff="部署后缺少优先级 110 或 111 的规则"
    elif [ "$(line_count "$certs_after")" -ne $(($(line_count "$certs_before") + added)) ]; then
      diff="监听器证书数量不对：应当只多 ${added} 张"
    fi
  fi
  [ -z "$diff" ] || { rollback_hint "$owned" "$listener"; die "$diff"; }

  check_targets 3 "$targets_before" >/dev/null
  log "栈 ${STACK} 部署完成，监听器原有项未变"
}

main "$@"
