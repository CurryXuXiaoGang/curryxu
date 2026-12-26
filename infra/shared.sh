#!/usr/bin/env bash
# 更新共用栈 mysecretary-base：先建变更集、按阶段清单检查，输入 yes 才执行同一份。要用管理员身份。
# 用法：shared.sh apply u1|u2|u3|u4|final    按阶段更新
#       shared.sh rollback u1|u2|u3|u4       退回一步。u4：把 4 个资源导回本栈；证书和解析记录
#                                            不支持导入，之后不能再往 u3、u2 退
#       shared.sh compare [u0|u1|u2|u3|u3r|final] 比对线上模板与本地模板，默认 final
#       shared.sh lock                        挂拒绝一切更新的栈策略
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"

STACK=mysecretary-base
CFN_DIR="$(cd "$(dirname "$0")" && pwd)/cfn"
USAGE="用法：shared.sh apply u1|u2|u3|u4|final | rollback u1|u2|u3|u4 | compare [u0|u1|u2|u3|u3r|final] | lock"
# 离开本栈的资源；u1 给它们加 Retain，u4 移出
LEAVING="Repository TaskSecurityGroup TargetGroup Certificate AppDbSecret DnsRecord"
NEUTRAL="NeutralCertificate NeutralDnsRecord"
SECRETARY_DOMAIN=mysecretary.curryxu.com
# u4 移出的资源带走的导出
LEAVING_EXPORTS="RepositoryUri TargetGroupArn TaskSecurityGroupId AppDbSecretArn"
# 步 9 移出的资源里支持导入的 4 个，和接手它们的秘书栈
IMPORTABLE="Repository TaskSecurityGroup TargetGroup AppDbSecret"
SITE_STACK=mysecretary-site
FOUND="" # rollback u4 查到的实物：逻辑ID 制表符 物理ID
RESOURCES="" # 前提检查读到的栈资源
POLL_SECONDS=5
WORK=""
RELOCK=0
PENDING="" # 建了还没执行的变更集
UPDATING=0 # 已发出执行、还没等到成功
HALF_RESTORED=0 # rollback u4 的导入做完了，输出还没补回

set_policy() { # Allow|Deny
  aws_cli cloudformation set-stack-policy --stack-name "$STACK" --stack-policy-body \
    "{\"Statement\":[{\"Effect\":\"$1\",\"Action\":\"Update:*\",\"Principal\":\"*\",\"Resource\":\"*\"}]}"
}

# 打印当前栈策略；没有时是 None
get_policy() {
  aws_cli cloudformation get-stack-policy --stack-name "$STACK" --query 'StackPolicyBody' --output text
}

# 栈策略收回、删变更集、临时目录清理只能放在同一个 EXIT 陷阱里
on_exit() {
  local rc=$?
  # 清理期间再按 Ctrl-C 会杀掉收回命令。忽略的信号子进程也继承
  trap '' INT TERM HUP
  if [ "$RELOCK" -eq 1 ]; then
    RELOCK=0
    if ! set_policy Deny; then
      printf '[错误] 栈策略没有收回，现在允许一切更新。查清原因后马上运行 infra/shared.sh lock\n' >&2
      rc=1
    fi
  fi
  [ -z "$PENDING" ] || delete_change_set "$PENDING"
  if [ "$UPDATING" -eq 1 ]; then
    printf '[错误] 没有确认更新成功，更新可能仍在进行。先查栈状态：aws cloudformation describe-stacks --stack-name %s --region %s；原因看 aws cloudformation describe-stack-events --stack-name %s --region %s。上面若提示栈策略没有收回，运行 infra/shared.sh lock\n' \
      "$STACK" "$AWS_REGION" "$STACK" "$AWS_REGION" >&2
  fi
  if [ "$HALF_RESTORED" -eq 1 ] && [ "$rc" -ne 0 ]; then
    printf '[错误] 4 个资源已经导入本栈，输出还没有补回。查清上面的原因（更新还在进行就等它结束）后重跑 infra/shared.sh rollback u4\n' >&2
  fi
  [ -z "$WORK" ] || rm -rf "$WORK"
  exit "$rc"
}

# 放开之前先记下要收回：设置命令中途失败时也会收回
unlock() {
  RELOCK=1
  set_policy Allow || die "放不开栈策略"
}

template_of() {
  case "$1" in
    final) echo "$CFN_DIR/shared.yaml" ;;
    *) echo "$CFN_DIR/shared-$1.yaml" ;;
  esac
}

# 删掉或移出（保留实物）的条目可能还列着，不算在栈里
stack_resources() { # [栈名]
  aws_cli cloudformation describe-stack-resources --stack-name "${1:-$STACK}" \
    --query "StackResources[?ResourceStatus!='DELETE_COMPLETE' && ResourceStatus!='DELETE_SKIPPED'].[LogicalResourceId,PhysicalResourceId]" \
    --output text
}

physical_of() { # 资源清单 逻辑ID
  printf '%s\n' "$1" | awk -F '\t' -v id="$2" '$1 == id { print $2 }'
}

delete_change_set() {
  aws_cli cloudformation delete-change-set --stack-name "$STACK" --change-set-name "$1" ||
    log "变更集 $1 没有删掉，手动删除"
}

has_word() { # 清单 单词
  case " $1 " in *" $2 "*) return 0 ;; esac
  return 1
}

# 参数：阶段键（如 apply-u2）、变更清单。不合规则时指出是哪一项并返回非零
check_changes() {
  local key="$1" rows="$2" required="" optional="" seen="|" bad=0
  local action id replacement policy scope item s ok extra
  case "$key" in
    apply-u1) for id in $NEUTRAL; do required="$required Add:$id"; done ;;
    rollback-u1) for id in $NEUTRAL; do required="$required Remove:$id"; done ;;
    apply-u2 | rollback-u2) required="Modify:HttpsListener" ;;
    apply-u3 | rollback-u3) required="Modify:DbSecurityGroup" ;;
    apply-u4)
      for id in $LEAVING; do
        # 证书和解析记录不支持导入：rollback u4 之后它们不在栈里，也就不用移出
        has_word "$IMPORTABLE" "$id" || [ -n "$(physical_of "$RESOURCES" "$id")" ] || continue
        required="$required Remove:$id"
      done
      ;;
    import-u4) for id in $IMPORTABLE; do required="$required Import:$id"; done ;;
  esac
  case "$key" in
    apply-u1 | rollback-u1) for id in $LEAVING; do optional="$optional Modify:$id"; done ;;
  esac

  while IFS=$'\t' read -r action id replacement policy scope; do
    [ -n "$action" ] || continue
    item="$action:$id"
    seen="$seen$item|"
    ok=1
    extra=0
    ! has_word "$optional" "$item" || extra=1
    case "$action" in
      Add) ;;
      Import) [ "$key" = import-u4 ] || ok=0 ;;
      # 只改策略的行可能不带 Replacement；下面再要求 Scope 只有策略
      Modify) [ "$replacement" = False ] || [ "$extra:$replacement" = "1:-" ] || ok=0 ;;
      Remove)
        if [ "$key" != rollback-u1 ] || ! has_word "$NEUTRAL" "$id"; then
          [ "$policy" = Retain ] || ok=0
        fi
        ;;
      *) ok=0 ;;
    esac
    if [ "$key" != apply-final ] && ! has_word "$required" "$item"; then
      if [ "$extra" -eq 1 ]; then
        # 可以有的改动只许是删除和替换策略
        for s in ${scope//,/ }; do
          case "$s" in DeletionPolicy | UpdateReplacePolicy) ;; *) ok=0 ;; esac
        done
      else
        ok=0
      fi
    fi
    if [ "$ok" -ne 1 ]; then
      printf '[错误] 不允许的变更：%s %s（Replacement=%s PolicyAction=%s Scope=%s）\n' \
        "$action" "$id" "$replacement" "$policy" "$scope" >&2
      bad=1
    fi
  done <<<"$rows"

  for item in $required; do
    case "$seen" in
      *"|$item|"*) ;;
      *)
        printf '[错误] 变更清单缺少：%s %s\n' "${item%%:*}" "${item#*:}" >&2
        bad=1
        ;;
    esac
  done
  return "$bad"
}

# 两次都有的逻辑 ID，物理 ID 必须相同
check_physical_ids() { # 之前 之后
  local id physical other now bad=0
  while IFS=$'\t' read -r id physical; do
    while IFS=$'\t' read -r other now; do
      if [ "$other" = "$id" ] && [ "$now" != "$physical" ]; then
        printf '[错误] %s 的物理 ID 变了：%s -> %s\n' "$id" "$physical" "$now" >&2
        bad=1
      fi
    done <<<"$2"
  done <<<"$1"
  return "$bad"
}

# 以下是建变更集之前的前提检查：变更清单合格不代表前提满足，顺序弄反时线上照样会断。
# 全用只读调用，查询失败也算不满足
unmet() {
  die "前提不满足：$1。没有建变更集"
}

# 打印证书的“状态 域名”
certificate() { # ARN
  aws_cli acm describe-certificate --certificate-arn "$1" \
    --query 'Certificate.[Status,DomainName]' --output text
}

# 栈里的这个证书资源必须已签发
require_issued() { # 逻辑ID
  local resources arn info
  resources="$(stack_resources)" || unmet "读不到栈里的资源"
  arn="$(physical_of "$resources" "$1")"
  [ -n "$arn" ] || unmet "栈里没有资源 $1"
  info="$(certificate "$arn")" || unmet "读不到证书 $1"
  case "$info" in
    ISSUED$'\t'*) ;;
    *) unmet "证书 $1 不是 ISSUED" ;;
  esac
}

# 默认证书和动作换掉之后，秘书的域名要靠证书列表和主机名规则接住
check_listener_ready() {
  local listener arns arn info targets target states state found=0
  listener="$(stack_output "$STACK" HttpsListenerArn)" || unmet "读不到栈输出 HttpsListenerArn"
  arns="$(aws_cli elbv2 describe-listener-certificates --listener-arn "$listener" \
    --query 'Certificates[?IsDefault==`false`].CertificateArn' --output text)" || unmet "读不到监听器的证书列表"
  for arn in $arns; do
    [ "$arn" != None ] || continue
    info="$(certificate "$arn")" || unmet "读不到证书列表里的证书"
    [ "$info" != "ISSUED"$'\t'"$SECRETARY_DOMAIN" ] || found=1
  done
  [ "$found" -eq 1 ] || unmet "监听器证书列表里没有已签发的 $SECRETARY_DOMAIN 证书（默认证书不算）"

  # 别的规则条件里有回源密钥：查询只取目标组 ARN，出错时也不回显响应
  targets="$(aws_cli elbv2 describe-rules --listener-arn "$listener" \
    --query 'Rules[?length(Conditions)==`1` && Conditions[0].Field==`"host-header"` && contains(Conditions[0].Values || `[]`, `"mysecretary.curryxu.com"`)].Actions[] | [?Type==`"forward"`].TargetGroupArn' \
    --output text 2>/dev/null)" || unmet "读不到监听器规则"
  found=0
  for target in $targets; do
    [ "$target" != None ] || continue
    states="$(aws_cli elbv2 describe-target-health --target-group-arn "$target" \
      --query 'TargetHealthDescriptions[].TargetHealth.State' --output text)" || unmet "读不到目标健康状态"
    for state in $states; do
      [ "$state" != healthy ] || found=1
    done
  done
  case "$targets" in
    "" | None) unmet "监听器上没有只按 $SECRETARY_DOMAIN 主机名转发的主机名规则" ;;
  esac
  [ "$found" -eq 1 ] || unmet "主机名规则的目标组里没有健康的目标"
}

# 去掉内联规则之前，要有另一条规则（临时的 5432-5433）放行秘书的任务
check_temporary_db_rule() {
  local database task sources source
  database="$(stack_output "$STACK" DbSecurityGroupId)" || unmet "读不到栈输出 DbSecurityGroupId"
  task="$(stack_output "$STACK" TaskSecurityGroupId)" || unmet "读不到栈输出 TaskSecurityGroupId"
  sources="$(aws_cli ec2 describe-security-group-rules --filters "Name=group-id,Values=$database" \
    --query 'SecurityGroupRules[?IsEgress==`false` && IpProtocol==`"tcp"` && FromPort<=`5432` && ToPort>=`5432` && !(FromPort==`5432` && ToPort==`5432`)].ReferencedGroupInfo.GroupId' \
    --output text)" || unmet "读不到数据库安全组的规则"
  for source in $sources; do
    [ "$source" != "$task" ] || return 0
  done
  unmet "数据库安全组里没有放行任务安全组 $task 到 5432 的临时规则"
}

# 导出还被别的栈引用时，CloudFormation 删不掉它
check_leaving_unused() {
  local status name export_name out
  status="$(stack_status mysecretary-db-admin)" || unmet "读不到栈 mysecretary-db-admin 的状态"
  [ "$status" = NONE ] || unmet "栈 mysecretary-db-admin 还在（${status}）"
  for name in $LEAVING_EXPORTS; do
    export_name="mysecretary-base-$name"
    # 没人引用时 CLI 是报错退出的
    if out="$(aws_cli cloudformation list-imports --export-name "$export_name" \
      --query 'Imports' --output text 2>&1)"; then
      unmet "导出 $export_name 仍被引用：$out"
    fi
    case "$out" in
      *"is not imported"*) ;;
      *) unmet "查不到导出 $export_name 有没有被引用：$out" ;;
    esac
  done
}

# rollback u4 之后证书和解析记录在栈外，u2、u1 的模板会让 CloudFormation 重新建它们
check_still_inside() {
  local resources id
  resources="$(stack_resources)" || unmet "读不到栈里的资源"
  for id in Certificate DnsRecord; do
    [ -n "$(physical_of "$resources" "$id")" ] ||
      unmet "栈里没有 ${id}，脚本不支持继续往前退：到这里为止，联系协调方"
  done
}

check_preconditions() { # 阶段键
  case "$1" in
    apply-u2)
      check_listener_ready
      require_issued NeutralCertificate
      ;;
    apply-u3) check_temporary_db_rule ;;
    apply-u4)
      check_leaving_unused
      RESOURCES="$(stack_resources)" || unmet "读不到栈里的资源"
      ;;
    # 退回后默认证书是旧证书
    rollback-u2)
      check_still_inside
      require_issued Certificate
      ;;
    rollback-u3) check_still_inside ;;
  esac
}

# 打印“状态 LastUpdatedTime”。限时靠轮询，单次查询不能拖久：只试一次、超时短。
# 不经 aws_cli：它把自己的超时放在最后，会盖掉这里的
stack_state() {
  AWS_MAX_ATTEMPTS=1 aws cloudformation describe-stacks --stack-name "$STACK" \
    --query 'Stacks[0].[StackStatus,LastUpdatedTime]' --output text \
    --cli-connect-timeout 5 --cli-read-timeout 10
}

# 读出 status、updated 两个变量；查询失败或结果缺一项返回非零。
# 从没更新过的栈 LastUpdatedTime 是 None，由调用处决定认不认
read_state() {
  local state
  status="" updated=""
  state="$(stack_state)" || return 1
  IFS=$'\t' read -r status updated <<<"$state"
  case "$status" in "" | None) return 1 ;; esac
  [ -n "$updated" ]
}

# 等本次更新结束：成功返回 0，回滚或失败返回 1，超时返回 2。超时不取消、不退回
wait_update() { # 限时秒 执行前的LastUpdatedTime 成功状态
  local limit="$1" before="$2" success="$3" start elapsed ok status updated started=0
  start="$(date +%s)"
  while :; do
    sleep "$POLL_SECONDS"
    ok=1
    # 执行之后一定有 LastUpdatedTime：读到 None 也是结果不全
    { read_state && [ "$updated" != None ]; } || ok=0
    elapsed=$(($(date +%s) - start))
    if [ "$ok" -eq 0 ]; then
      log "查询栈状态失败（已 ${elapsed} 秒），继续等"
    else
      log "栈状态 ${status}（已 ${elapsed} 秒）"
      # 刚执行完可能还读到上一次更新的结果：时间变了或见过进行中，才算本次的
      case "$status" in *_IN_PROGRESS) started=1 ;; esac
      [ "$updated" = "$before" ] || started=1
      if [ "$started" -eq 1 ]; then
        case "$status" in
          "$success") return 0 ;;
          *ROLLBACK* | *FAILED*)
            printf '[错误] 更新失败，栈状态 %s\n' "$status" >&2
            return 1
            ;;
        esac
      fi
    fi
    [ "$elapsed" -lt "$limit" ] || return 2
  done
}

# 超时后下一步怎么做。更新进行中建不了变更集
timeout_advice() { # apply|rollback 阶段
  printf '更新结束前建不了变更集。原因查：aws cloudformation describe-stack-events --stack-name %s --region %s\n' \
    "$STACK" "$AWS_REGION"
  case "$1-$2" in
    apply-u2)
      printf '二选一：等它结束后运行 infra/shared.sh rollback u2；或趁栈还是 UPDATE_IN_PROGRESS 运行 aws cloudformation cancel-update-stack --stack-name %s --region %s，CloudFormation 会自己退回上一份模板，那样不用再 rollback u2\n' \
        "$STACK" "$AWS_REGION"
      ;;
    rollback-u2) printf '等它结束。不要取消这次更新：取消会退回 u2 的状态\n' ;;
    *) printf '等它结束，看事件，再按结果重跑 %s %s 或退回\n' "$1" "$2" ;;
  esac
}

confirm() { # 提示
  local answer=""
  printf '%s' "$1"
  read -r answer || true
  [ "$answer" != yes ] || return 0
  [ "$HALF_RESTORED" -eq 0 ] || die "没有输入 yes，第 2 步没有执行"
  die "没有输入 yes，什么都没改"
}

require_updatable() {
  local status
  status="$(stack_status "$STACK")"
  case "$status" in
    CREATE_COMPLETE | UPDATE_COMPLETE | UPDATE_ROLLBACK_COMPLETE | IMPORT_COMPLETE | IMPORT_ROLLBACK_COMPLETE) ;;
    *) die "栈 $STACK 处于 ${status}，不能更新。没有做任何改动" ;;
  esac
}

update() { # apply|rollback 阶段 模板
  local verb="$1" stage="$2" template="$3" resources

  require_updatable
  if [ "$verb-$stage" = apply-final ]; then
    resources="$(stack_resources)" || die "读不到栈里的资源"
    if printf '%s\n' "$resources" | grep -q "^TargetGroup$(printf '\t')"; then
      die "栈 $STACK 里还有秘书的 TargetGroup，先做完迁移（apply u4）。没有做任何改动"
    fi
  fi

  check_preconditions "$verb-$stage"
  change_set "$verb-$stage" "$verb" "$stage" "$template"
}

# 建变更集、按清单检查、输入 yes 后执行同一份。给了导入清单就建 IMPORT 变更集。
# 阶段键决定清单规则和限时
change_set() { # 阶段键 apply|rollback 阶段 模板 [导入清单文件]
  local key_name="$1" verb="$2" stage="$3" template="$4" import="${5:-}"
  local keys key name rows reason before after policy updated limit rc
  local existing="" type=UPDATE success=UPDATE_COMPLETE done_message="$2 $3 完成"
  local parameters=() extra=()

  # 只取参数名，值一律沿用，脚本不读
  keys="$(aws_cli cloudformation validate-template --template-body "file://$template" \
    --query 'Parameters[].ParameterKey' --output text)" || die "模板校验失败"
  if [ -n "$import" ]; then
    type=IMPORT success=IMPORT_COMPLETE done_message="第 1 步（导入）完成"
    # 导入模板比线上多出的参数没有旧值，用模板默认值
    existing="$(aws_cli cloudformation describe-stacks --stack-name "$STACK" \
      --query 'Stacks[0].Parameters[].ParameterKey' --output text)" || die "读不到栈参数"
    existing="$(printf '%s' "$existing" | tr -s '[:space:]' ' ')"
    [ -n "$existing" ] || die "读不到栈参数"
  fi
  for key in $keys; do
    [ "$key" = None ] || { [ -n "$import" ] && ! has_word "$existing" "$key"; } ||
      parameters+=("ParameterKey=$key,UsePreviousValue=true")
  done

  if [ -n "$import" ]; then
    name="shared-$stage-import-$(date +%s)"
    # 导入时不能改栈标签，不传就沿用
    extra=(--resources-to-import "file://$import")
  else
    name="shared-$stage-$(date +%s)"
    extra=(--tags 'Key=Project,Value=mysecretary')
  fi
  # 建之前就记下：建的途中被中断，服务端也可能已经有了
  PENDING="$name"
  aws_cli cloudformation create-change-set --stack-name "$STACK" --change-set-name "$name" \
    --change-set-type "$type" "${extra[@]}" \
    --template-body "file://$template" \
    ${parameters[@]+--parameters "${parameters[@]}"} >/dev/null || die "建变更集失败"

  if ! aws_cli cloudformation wait change-set-create-complete --stack-name "$STACK" --change-set-name "$name"; then
    reason="$(aws_cli cloudformation describe-change-set --stack-name "$STACK" --change-set-name "$name" \
      --query '[Status,StatusReason]' --output text)" || die "读不到变更集 $name 的状态"
    case "${import:+import }$reason" in
      "import "*) die "变更集生成失败：$reason" ;;
      *"didn't contain changes"* | *"No updates are to be performed"*) ;;
      *) die "变更集生成失败：$reason" ;;
    esac
    echo "变更集为空，没有要改的"
    HALF_RESTORED=0
    # 迁移完成后的验证：栈策略能放开也能收回
    if [ "$key_name" = apply-final ]; then
      policy="$(get_policy)" || die "读不到栈策略"
      case "$policy" in
        *'"Deny"'*)
          unlock
          set_policy Deny || die "栈策略没有收回"
          RELOCK=0
          echo "栈策略放开并收回正常"
          ;;
      esac
    fi
    return 0
  fi

  rows="$(aws_cli cloudformation describe-change-set --stack-name "$STACK" --change-set-name "$name" \
    --query 'Changes[].ResourceChange.[Action, LogicalResourceId, Replacement || `"-"`, PolicyAction || `"-"`, join(`","`, Scope || `[]`) || `"-"`]' \
    --output text)" || die "读不到变更清单"
  [ "$rows" != None ] || rows=""
  [ -n "$rows" ] || echo "没有资源变更：线上与模板只差输出（Outputs）一类不涉及资源的内容"
  printf '变更清单（动作 逻辑ID Replacement PolicyAction Scope）：\n%s\n' "$rows"
  if ! check_changes "$key_name" "$rows"; then
    die "变更清单超出 $verb $stage 允许的范围，没有执行"
  fi

  if [ "$key_name" = apply-final ]; then
    case $'\n'"$rows" in
      *$'\n'Remove$'\t'*) confirm "有删除项（移出后实物保留），输入 yes 确认删除：" ;;
    esac
  fi
  confirm "输入 yes 执行："

  before="$(stack_resources)" || die "读不到栈里的资源"
  policy="$(get_policy)" || die "读不到栈策略"
  read_state || die "读不到栈状态"
  case "$policy" in *'"Deny"'*) unlock ;; esac
  PENDING=""
  UPDATING=1
  aws_cli cloudformation execute-change-set --stack-name "$STACK" --change-set-name "$name" ||
    die "执行变更集的命令失败"
  # 换监听器默认动作的两步直接影响线上，只等 3 分钟就要决定怎么办
  case "$key_name" in
    apply-u2 | rollback-u2) limit=180 ;;
    *) limit=1200 ;;
  esac
  rc=0
  wait_update "$limit" "$updated" "$success" || rc=$?
  case "$rc" in
    0) ;;
    2)
      timeout_advice "$verb" "$stage" >&2
      die "超过 ${limit} 秒还没结束，不再等。超时不等于失败"
      ;;
    *) die "原因看 aws cloudformation describe-stack-events --stack-name $STACK --region $AWS_REGION" ;;
  esac
  UPDATING=0
  # 导入那一步进来时本来就是 0
  HALF_RESTORED=0
  after="$(stack_resources)" || die "更新完成，但读不到资源，没有核对物理 ID"
  check_physical_ids "$before" "$after" || die "更新完成，但有资源的物理 ID 变了"
  log "$done_message"
}

# ---------------------------------------------------------------- 退回步 9

only_one() { # 说明 查到的值
  local what="$1"
  # shellcheck disable=SC2086
  set -- $2
  [ "${1:-}" != None ] || shift
  [ $# -eq 1 ] || unmet "$what 应恰好一个，查到 $# 个"
}

# 4 个实物各查到恰好一个，结果放 FOUND
find_importable() {
  local repository group secret arn deleted vpc description security_group
  repository="$(aws_cli ecr describe-repositories --repository-names mysecretary-backend \
    --query 'repositories[].repositoryName' --output text)" || unmet "查不到镜像仓库 mysecretary-backend"
  only_one "镜像仓库 mysecretary-backend" "$repository"
  group="$(aws_cli elbv2 describe-target-groups --names mysecretary-tg \
    --query 'TargetGroups[].TargetGroupArn' --output text)" || unmet "查不到目标组 mysecretary-tg"
  only_one "目标组 mysecretary-tg" "$group"
  # 只读 ARN 和删除时间，不读密钥内容
  secret="$(aws_cli secretsmanager describe-secret --secret-id mysecretary/app-db \
    --query '[ARN, DeletedDate || `"-"`]' --output text)" || unmet "查不到密钥 mysecretary/app-db"
  IFS=$'\t' read -r arn deleted <<<"$secret"
  only_one "密钥 mysecretary/app-db" "$arn"
  [ "$deleted" = - ] || unmet "密钥 mysecretary/app-db 已排期删除"
  vpc="$(aws_cli cloudformation describe-stacks --stack-name "$STACK" \
    --query "Stacks[0].Parameters[?ParameterKey=='VpcId'].ParameterValue | [0]" --output text)" ||
    unmet "读不到栈参数 VpcId"
  case "$vpc" in "" | None) unmet "读不到栈参数 VpcId" ;; esac
  # 安全组没有固定名字，按模板里的描述找
  description="$(awk '/^  TaskSecurityGroup:$/ { found = 1 }
    found && sub(/^      GroupDescription: /, "") { print; exit }' "$CFN_DIR/shared-u4i.yaml")"
  security_group="$(aws_cli ec2 describe-security-groups --filters \
    "[{\"Name\":\"description\",\"Values\":[\"$description\"]},{\"Name\":\"vpc-id\",\"Values\":[\"$vpc\"]}]" \
    --query 'SecurityGroups[].GroupId' --output text)" || unmet "查不到任务安全组"
  only_one "任务安全组（按描述和 VPC）" "$security_group"
  FOUND="Repository"$'\t'"$repository"$'\n'"TaskSecurityGroup"$'\t'"$security_group"
  FOUND="$FOUND"$'\n'"TargetGroup"$'\t'"$group"$'\n'"AppDbSecret"$'\t'"$arn"
}

# 一个实物只能归一个栈：秘书栈还管着就不能导回
check_site_released() {
  local status theirs id physical other now
  status="$(stack_status "$SITE_STACK")" || unmet "读不到栈 $SITE_STACK 的状态"
  case "$status" in
    NONE | REVIEW_IN_PROGRESS) return 0 ;;
    *_IN_PROGRESS) unmet "栈 $SITE_STACK 处于 ${status}，等它结束" ;;
  esac
  theirs="$(stack_resources "$SITE_STACK")" || unmet "读不到栈 $SITE_STACK 的资源"
  while IFS=$'\t' read -r id physical; do
    while IFS=$'\t' read -r other now; do
      [ "$other" != "$id" ] && [ "$now" != "$physical" ] ||
        unmet "栈 $SITE_STACK 里还有 ${other}（${now}）。先从 $SITE_STACK 移出（保留实物）"
    done <<<"$theirs"
  done <<<"$FOUND"
}

# 栈里这 4 个资源的物理 ID 要和查到的实物一致
check_found() { # 资源清单
  local id physical bad=0
  while IFS=$'\t' read -r id physical; do
    if [ "$(physical_of "$1" "$id")" != "$physical" ]; then
      printf '[错误] %s 在栈里的物理 ID 与查到的实物 %s 不一致\n' "$id" "$physical" >&2
      bad=1
    fi
  done <<<"$FOUND"
  return "$bad"
}

# 步 9 的退回：第 1 步导入（导入时不能改输出），第 2 步补输出。第 1 步做完后重跑只做第 2 步
rollback_u4() {
  local resources after id present=0 import logical physical entry entries=""
  require_updatable
  resources="$(stack_resources)" || unmet "读不到栈里的资源"
  for id in Certificate DnsRecord; do
    [ -z "$(physical_of "$resources" "$id")" ] ||
      unmet "栈里还有 ${id}：步 9（apply u4）没做过，没有要导回的"
  done
  for id in $IMPORTABLE; do
    [ -z "$(physical_of "$resources" "$id")" ] || present=$((present + 1))
  done
  case "$present" in
    0 | 4) ;;
    *) unmet "4 个资源（${IMPORTABLE}）只有一部分在栈里" ;;
  esac
  find_importable
  check_site_released

  if [ "$present" -eq 4 ]; then
    check_found "$resources" || unmet "栈里的资源和实物对不上"
    echo "4 个资源已经在栈里，跳过第 1 步（导入）"
    HALF_RESTORED=1
  else
    echo "第 1 步：导入 4 个资源"
    while IFS=$'\t' read -r logical physical; do
      case "$logical" in
        Repository) entry='"AWS::ECR::Repository","ResourceIdentifier":{"RepositoryName"' ;;
        TaskSecurityGroup) entry='"AWS::EC2::SecurityGroup","ResourceIdentifier":{"Id"' ;;
        TargetGroup) entry='"AWS::ElasticLoadBalancingV2::TargetGroup","ResourceIdentifier":{"TargetGroupArn"' ;;
        AppDbSecret) entry='"AWS::SecretsManager::Secret","ResourceIdentifier":{"Id"' ;;
      esac
      entries="$entries${entries:+,}{\"LogicalResourceId\":\"$logical\",\"ResourceType\":$entry:\"$physical\"}}"
    done <<<"$FOUND"
    WORK="$(mktemp -d "${TMPDIR:-/tmp}/shared.XXXXXX")" || die "建不了临时目录"
    import="$WORK/import.json"
    printf '[%s]\n' "$entries" >"$import"
    change_set import-u4 rollback u4 "$CFN_DIR/shared-u4i.yaml" "$import"
    after="$(stack_resources)" || die "导入完成，但读不到资源，没有核对物理 ID"
    check_found "$after" || die "导入完成，但物理 ID 和导入前查到的不一致。不要继续，联系协调方"
    HALF_RESTORED=1
    # 两步之间不留着放开的栈策略
    if [ "$RELOCK" -eq 1 ]; then
      set_policy Deny || die "栈策略没有收回"
      RELOCK=0
    fi
  fi

  echo "第 2 步：补 4 个输出"
  change_set rollback-u4 rollback u4 "$CFN_DIR/shared-u3r.yaml"
  after="$(stack_resources)" || die "读不到栈里的资源，没有核对物理 ID"
  check_found "$after" || die "有资源的物理 ID 和导入前查到的不一致"
  echo "rollback u4 完成。证书和解析记录仍在栈外；不要再跑 rollback u3、u2，联系协调方"
}

# CloudFormation 存下的模板里非 ASCII 字符变成 ?，两边按同样办法归一
normalize() {
  python3 -I -c 'import re, sys
text = sys.stdin.buffer.read().decode("utf-8")
for line in re.sub(r"[^\x00-\x7f]", "?", text).split("\n"):
    line = line.rstrip()
    if line and not line.lstrip().startswith("#"):
        print(line)'
}

compare() { # 阶段
  local template
  template="$(template_of "$1")"
  WORK="$(mktemp -d "${TMPDIR:-/tmp}/shared.XXXXXX")" || die "建不了临时目录"
  aws_cli cloudformation get-template --stack-name "$STACK" --template-stage Original \
    --query 'TemplateBody' --output text >"$WORK/live.raw" || die "读不到线上模板"
  normalize <"$WORK/live.raw" >"$WORK/live" || die "处理线上模板失败"
  normalize <"$template" >"$WORK/local" || die "处理本地模板失败"
  if diff "$WORK/live" "$WORK/local"; then
    echo "一致：线上模板与 ${template##*/}"
  else
    die "线上模板与 ${template##*/} 不一致（< 线上，> 本地）"
  fi
}

lock() {
  local policy
  set_policy Deny || die "设栈策略失败"
  policy="$(get_policy)" || die "读不到栈策略"
  case "$policy" in
    *'"Deny"'*) log "栈 $STACK 已锁定" ;;
    *) die "读回的栈策略里没有 Deny" ;;
  esac
}

main() {
  case "$# ${1:-} ${2:-}" in
    "2 apply u1" | "2 apply u2" | "2 apply u3" | "2 apply u4" | "2 apply final") ;;
    "2 rollback u1" | "2 rollback u2" | "2 rollback u3" | "2 rollback u4") ;;
    "1 compare " | "2 compare u0" | "2 compare u1" | "2 compare u2" | "2 compare u3" | "2 compare u3r" | "2 compare final") ;;
    "1 lock ") ;;
    *) die "$USAGE" ;;
  esac
  require_cmd aws python3
  trap on_exit EXIT
  # 被中断时也要走 EXIT 陷阱收回栈策略
  trap 'exit 130' INT
  trap 'exit 143' TERM HUP

  case "$1 ${2:-}" in
    "apply u4") update apply u4 "$(template_of final)" ;;
    "apply "*) update apply "$2" "$(template_of "$2")" ;;
    # 退回到上一阶段的模板
    "rollback u1") update rollback u1 "$(template_of u0)" ;;
    "rollback u2") update rollback u2 "$(template_of u1)" ;;
    "rollback u3") update rollback u3 "$(template_of u2)" ;;
    "rollback u4") rollback_u4 ;;
    "compare "*) compare "${2:-final}" ;;
    "lock ") lock ;;
  esac
}

# CLI 的报错常带调用者 ARN，SSO 的会话名往往就是邮箱：整个脚本的 stderr 都过一遍。
# 用管道而不是进程替换：脚本要等过滤器写完才退出
mask_emails() {
  # Ctrl-C 发给整个进程组：过滤器先死的话，收回栈策略时写 stderr 会收到 SIGPIPE
  trap '' INT TERM HUP
  # -u：stderr 接管道时 sed 默认攒够一块才写，进度行就看不到了
  LC_ALL=C sed -u -E 's/[A-Za-z0-9._%+=,-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/***/g'
}

# 内层括号不能省：bash 3.2 在管道自带的子 shell 里不执行 EXIT 陷阱
{ (main "$@") 2>&1 1>&3 | mask_emails >&2; } 3>&1
