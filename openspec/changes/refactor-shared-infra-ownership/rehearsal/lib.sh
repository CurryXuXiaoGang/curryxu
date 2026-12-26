# shellcheck shell=bash
# 演练脚本的公共部分，只供 rehearse.sh source。兼容 bash 3.2。
# 所有写操作都在这里或 tests.sh 里，名字先过 guard_name / guard_fqdn / guard_record。

ZONE_NAME=curryxu.com
ADMIN_SUFFIX=':user/admin'
STATE_DIR="${REHEARSAL_STATE:-$REHEARSAL_DIR/.state}"
RECORDS="$STATE_DIR/records.tsv" # 类型<TAB>编号；清理只认这一份
DONE_FILE="$STATE_DIR/deleted.tsv"
# shellcheck disable=SC2034  # rehearse.sh 和 cases.sh 用
WORK="$STATE_DIR/work"
TAB="$(printf '\t')"

# ---------------------------------------------------------------- 名字限制

guard_name() {
  [[ $1 =~ ^rehearsal-[a-z0-9-]+$ ]] || die "拒绝：名字不是 rehearsal- 开头：$1"
}

# 脚本和模板能写的解析记录名
guard_fqdn() {
  [[ $1 =~ ^rehearsal-[a-z0-9-]+\.curryxu\.com\.?$ ]] || die "拒绝：解析记录名不是 rehearsal- 开头：$1"
}

# 清理时能删的记录：上面那种，外加证书服务为它们写的验证记录 _xxx.rehearsal-….curryxu.com
guard_record() {
  [[ $1 =~ ^(_[a-z0-9]+\.)?rehearsal-[a-z0-9-]+\.curryxu\.com\.$ ]] || die "拒绝删除记录：$1"
}

# 模板里出现的 curryxu.com 名字只能是 rehearsal- 开头的
guard_template() {
  local bad
  bad="$(grep -oE '[A-Za-z0-9_.-]*curryxu\.com' "$1" | grep -v '^rehearsal-' || true)"
  [ -z "$bad" ] || die "拒绝：模板里有不是 rehearsal- 开头的域名：$bad"
}

# ---------------------------------------------------------------- 本地记录

record() {
  [ -n "$2" ] && [ "$2" != None ] || die "要记录的编号是空的（$1）"
  grep -qxF -- "$1$TAB$2" "$RECORDS" 2>/dev/null || printf '%s\t%s\n' "$1" "$2" >>"$RECORDS"
}

recorded() {
  [ -f "$RECORDS" ] || return 0
  awk -F '\t' -v k="$1" '$1 == k {print $2}' "$RECORDS"
}

is_done() { grep -qxF -- "$1$TAB$2" "$DONE_FILE" 2>/dev/null; }
mark_done() { printf '%s\t%s\n' "$1" "$2" >>"$DONE_FILE"; }

# ---------------------------------------------------------------- 结果

# 用法：expect 项目 预期 实际
expect() {
  local verdict=通过
  [ "$2" = "$3" ] || verdict=不过
  printf '  [%s] %s\n        预期：%s\n        实际：%s\n' "$verdict" "$1" "$2" "${3:-（空）}"
  printf '%s\t%s\t%s\n' "$CURRENT" "$verdict" "$1" >>"$RESULTS"
}

# ---------------------------------------------------------------- 开头检查

check_identity_region() {
  local arn region
  arn="$(aws_cli sts get-caller-identity --query Arn --output text)" || die "读不到当前身份"
  case "$arn" in
    *"$ADMIN_SUFFIX") ;;
    *) die "当前身份是 ${arn##*:}，演练要管理员（user/admin）。什么都没做。" ;;
  esac
  region="${REHEARSAL_CALLER_REGION:-}"
  [ -n "$region" ] || region="$(aws configure get region || true)"
  [ "$region" = ap-southeast-1 ] || die "区域是 ${region:-未设置}，应为 ap-southeast-1。什么都没做。"
}

find_zone() {
  local line id name
  line="$(aws_cli route53 list-hosted-zones-by-name --dns-name "$ZONE_NAME" --max-items 1 \
    --query 'HostedZones[0].[Id,Name]' --output text)" || die "查不到托管区"
  IFS="$TAB" read -r id name <<<"$line"
  [ "$name" = "$ZONE_NAME." ] || die "找不到托管区 $ZONE_NAME"
  ZONE_ID="${id##*/}"
}

# 账号里 rehearsal- 开头的东西，每行一个。只用来拦住开跑和事后核对，从不据此删除
leftovers() {
  local q
  aws_cli cloudformation describe-stacks \
    --query "Stacks[?starts_with(StackName,'rehearsal-')].StackName" --output text || return 1
  aws_cli secretsmanager list-secrets --include-planned-deletion \
    --query "SecretList[?starts_with(Name,'rehearsal-')].Name" --output text || return 1
  aws_cli ecr describe-repositories \
    --query "repositories[?starts_with(repositoryName,'rehearsal-')].repositoryName" --output text || return 1
  aws_cli elbv2 describe-target-groups \
    --query "TargetGroups[?starts_with(TargetGroupName,'rehearsal-')].TargetGroupName" --output text || return 1
  aws_cli elbv2 describe-load-balancers \
    --query "LoadBalancers[?starts_with(LoadBalancerName,'rehearsal-')].LoadBalancerName" --output text || return 1
  aws_cli ec2 describe-security-groups --filters 'Name=group-name,Values=rehearsal-*' \
    --query 'SecurityGroups[].GroupName' --output text || return 1
  aws_cli acm list-certificates \
    --query "CertificateSummaryList[?starts_with(DomainName,'rehearsal-')].DomainName" --output text || return 1
  q="ResourceRecordSets[?starts_with(Name,'rehearsal-') || contains(Name,'.rehearsal-')].Name"
  aws_cli route53 list-resource-record-sets --hosted-zone-id "$ZONE_ID" --query "$q" --output text || return 1
}

preflight() {
  check_identity_region
  find_zone
  [ ! -s "$RECORDS" ] || die "本地还有上一次的记录 ${RECORDS}。先运行 rehearse.sh cleanup。"
  local found
  found="$(leftovers)" || die "查不全账号里的旧东西。什么都没做。"
  found="$(printf '%s' "$found" | tr '\t' '\n' | grep -v '^$' || true)"
  [ -z "$found" ] || die "账号里已经有 rehearsal- 开头的东西，什么都没做：
$found"
}

# ---------------------------------------------------------------- 栈操作

stack_state() {
  aws_cli cloudformation describe-stacks --stack-name "$1" --query 'Stacks[0].StackStatus' --output text
}

# 用法：create_stack 名字 模板。结果放 STACK_ID；一拿到编号就记下
create_stack() {
  guard_name "$1"
  guard_template "$2"
  STACK_ID="$(aws_cli cloudformation create-stack --stack-name "$1" --template-body "file://$2" \
    --tags Key=Project,Value=rehearsal --query StackId --output text)"
  record stack "$STACK_ID"
  local rc=0
  ! grep -q 'AWS::CertificateManager::Certificate$' "$2" || watch_certs "$STACK_ID"
  aws_cli cloudformation wait stack-create-complete --stack-name "$STACK_ID" || rc=$?
  harvest_stack "$STACK_ID"
  [ "$rc" -eq 0 ] || die "栈 $1 没有建成"
}

# 证书建失败会被回滚删掉，验证记录却留着：趁建栈时就把记录名记下
watch_certs() {
  local i arns arn missing
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
    arns="$(aws_cli cloudformation list-stack-resources --stack-name "$1" \
      --query "StackResourceSummaries[?ResourceType=='AWS::CertificateManager::Certificate'].PhysicalResourceId" \
      --output text)" || arns=""
    missing=1
    for arn in $arns; do
      case "$arn" in
        arn:*) ;;
        *) continue ;;
      esac
      [ "$missing" = 2 ] || missing=0
      record cert "$arn"
      harvest_validation "$arn" || missing=2
    done
    [ "$missing" != 0 ] || return 0
    [ "$i" -eq 12 ] || sleep "${REHEARSAL_RETRY_DELAY:-10}"
  done
}

# 用法：plan 栈编号 模板 [UPDATE|IMPORT 导入清单]。结果放 CS、CHANGES（每行 动作:逻辑ID:是否替换）
plan() {
  local type="${3:-UPDATE}"
  CS_SEQ=$((${CS_SEQ:-0} + 1))
  local name="rehearsal-cs-$CURRENT-$CS_SEQ"
  set -- "$1" "$2" "$type" "${4:-}"
  guard_template "$2"
  if [ "$type" = IMPORT ]; then
    CS="$(aws_cli cloudformation create-change-set --stack-name "$1" --change-set-name "$name" \
      --change-set-type IMPORT --template-body "file://$2" --resources-to-import "file://$4" \
      --query Id --output text)"
  else
    CS="$(aws_cli cloudformation create-change-set --stack-name "$1" --change-set-name "$name" \
      --template-body "file://$2" --query Id --output text)"
  fi
  if ! aws_cli cloudformation wait change-set-create-complete --change-set-name "$CS"; then
    local reason
    reason="$(aws_cli cloudformation describe-change-set --change-set-name "$CS" --query StatusReason --output text)"
    case "$reason" in
      *"didn't contain changes"* | *"No updates are to be performed"*)
        CS="" CHANGES=无变更
        return 0
        ;;
    esac
    die "变更集没建成：$reason"
  fi
  CHANGES="$(aws_cli cloudformation describe-change-set --change-set-name "$CS" \
    --query "Changes[].ResourceChange.join(':',[Action,LogicalResourceId,Replacement||'-'])" --output text |
    tr '\t' '\n' | grep -v -e '^$' -e '^None$' | sort | tr '\n' ' ' || true)"
  CHANGES="${CHANGES% }"
}

# 用法：apply 栈编号 [update|import]
apply() {
  [ -n "$CS" ] || return 0
  aws_cli cloudformation execute-change-set --change-set-name "$CS" || return 1
  local rc=0
  aws_cli cloudformation wait "stack-${2:-update}-complete" --stack-name "$1" || rc=$?
  harvest_stack "$1"
  return "$rc"
}

physical() {
  aws_cli cloudformation describe-stack-resource --stack-name "$1" --logical-resource-id "$2" \
    --query StackResourceDetail.PhysicalResourceId --output text
}

# 把栈里现有的资源编号记下来。只读栈编号来自本地记录的栈
harvest_stack() {
  local lines type id
  lines="$(aws_cli cloudformation list-stack-resources --stack-name "$1" \
    --query "StackResourceSummaries[?ResourceStatus!='DELETE_COMPLETE'].[ResourceType,PhysicalResourceId]" \
    --output text)" || return 1
  while IFS="$TAB" read -r type id; do
    [ -n "$id" ] && [ "$id" != None ] || continue
    case "$type" in
      AWS::EC2::SecurityGroup) record sg "$id" ;;
      AWS::ElasticLoadBalancingV2::TargetGroup) record tg "$id" ;;
      AWS::ElasticLoadBalancingV2::LoadBalancer) record alb "$id" ;;
      AWS::ECR::Repository) guard_name "$id" && record ecr "$id" ;;
      AWS::SecretsManager::Secret) record secret "$id" ;;
      AWS::CertificateManager::Certificate) record cert "$id" ;;
    esac
  done <<<"$lines"
}

# 证书的验证记录是证书服务写的，从证书上读出名字记下
harvest_validation() {
  local name
  name="$(aws_cli acm describe-certificate --certificate-arn "$1" \
    --query 'Certificate.DomainValidationOptions[0].ResourceRecord.Name' --output text)" || return 1
  [ -n "$name" ] && [ "$name" != None ] || return 1
  guard_record "$name"
  record record "$name|CNAME"
}

# ---------------------------------------------------------------- 清理

gone() {
  case "$1" in
    *"does not exist"* | *NotFound* | *"not found"*) return 0 ;;
    *) return 1 ;;
  esac
}

# 用法：drop 类型 编号 命令…。成功或本来就没有都算删掉
drop() {
  local kind="$1" id="$2" out rc=0
  shift 2
  is_done "$kind" "$id" && return 0
  out="$("$@" 2>&1)" || rc=$?
  if [ "$rc" -eq 0 ] || gone "$out"; then
    mark_done "$kind" "$id"
    printf '  已删 %s %s\n' "$kind" "$id"
    return 0
  fi
  printf '  暂时删不掉 %s %s：%s\n' "$kind" "$id" "$out" >&2
  return 1
}

# 参数：安全组|规则编号
revoke_rule() {
  aws_cli ec2 revoke-security-group-ingress --group-id "${1%|*}" --security-group-rule-ids "${1#*|}"
}

delete_stack() {
  aws_cli cloudformation update-termination-protection --stack-name "$1" --no-enable-termination-protection >/dev/null || true
  aws_cli cloudformation delete-stack --stack-name "$1" &&
    aws_cli cloudformation wait stack-delete-complete --stack-name "$1"
}

delete_record() {
  local name="${1%|*}" type="${1#*|}" set
  guard_record "$name"
  set="$(aws_cli route53 list-resource-record-sets --hosted-zone-id "$ZONE_ID" \
    --query "ResourceRecordSets[?Name=='$name' && Type=='$type'] | [0]" --output json)" || return 1
  [ -n "$set" ] && [ "$set" != null ] || return 0
  aws_cli route53 change-resource-record-sets --hosted-zone-id "$ZONE_ID" \
    --change-batch "{\"Changes\":[{\"Action\":\"DELETE\",\"ResourceRecordSet\":$set}]}"
}

cleanup() {
  check_identity_region
  find_zone
  [ -s "$RECORDS" ] || {
    echo "没有本地记录，没有东西可删。"
    return 0
  }
  local id pass failed
  for id in $(recorded stack); do
    is_done stack "$id" || harvest_stack "$id" || true
  done
  for id in $(recorded cert); do
    is_done cert "$id" || harvest_validation "$id" 2>/dev/null || true
  done
  # 后建的栈先删：秘书角色的栈挂在前一个栈的监听器上
  for id in $(recorded stack | awk '{a[NR]=$0} END {for (i=NR;i>0;i--) print a[i]}'); do
    drop stack "$id" delete_stack "$id" || true
  done
  # 安全组互相引用、负载均衡释放网卡要时间，所以多试几轮
  for pass in 1 2 3 4 5 6; do
    failed=0
    for id in $(recorded sgrule); do drop sgrule "$id" revoke_rule "$id" || failed=1; done
    for id in $(recorded alb); do drop alb "$id" aws_cli elbv2 delete-load-balancer --load-balancer-arn "$id" || failed=1; done
    for id in $(recorded tg); do drop tg "$id" aws_cli elbv2 delete-target-group --target-group-arn "$id" || failed=1; done
    for id in $(recorded cert); do drop cert "$id" aws_cli acm delete-certificate --certificate-arn "$id" || failed=1; done
    for id in $(recorded sg); do drop sg "$id" aws_cli ec2 delete-security-group --group-id "$id" || failed=1; done
    for id in $(recorded ecr); do drop ecr "$id" aws_cli ecr delete-repository --repository-name "$id" --force || failed=1; done
    for id in $(recorded secret); do
      drop secret "$id" aws_cli secretsmanager delete-secret --secret-id "$id" --force-delete-without-recovery || failed=1
    done
    for id in $(recorded record); do drop record "$id" delete_record "$id" || failed=1; done
    [ "$failed" -eq 0 ] && break
    [ "$pass" -lt 6 ] && sleep "${REHEARSAL_RETRY_DELAY:-30}"
  done
  local left
  left="$(leftovers | tr '\t' '\n' | grep -v '^$' || true)"
  [ -z "$left" ] || printf '账号里还看得到（刚删的可能要几分钟才消失）：\n%s\n' "$left"
  [ "$failed" -eq 0 ] || {
    echo "有删不掉的，记录保留着，过几分钟再运行一次 cleanup。"
    return 1
  }
  mv "$RECORDS" "$RECORDS.$(date +%m%d%H%M%S).done"
  [ ! -f "$DONE_FILE" ] || mv "$DONE_FILE" "$DONE_FILE.$(date +%m%d%H%M%S).done"
  echo "清理完成。"
}
