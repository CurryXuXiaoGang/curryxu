# shellcheck shell=bash
# 由 run.sh source。

SHARED_SH="$INFRA_DIR/shared.sh"
_CHANGES='aws cloudformation describe-change-set*ResourceChange*'
_STATUS='aws cloudformation describe-change-set*StatusReason*'
_STACKS='aws cloudformation describe-stacks'
_RES='aws cloudformation describe-stack-resources'
_POLICY='aws cloudformation get-stack-policy'
_STATE='aws cloudformation describe-stacks*LastUpdatedTime*'
_DENY='{"Statement":[{"Effect":"Deny","Action":"Update:*","Principal":"*","Resource":"*"}]}'
_ALLOW='{"Statement":[{"Effect":"Allow","Action":"Update:*","Principal":"*","Resource":"*"}]}'
_SIX="Repository TaskSecurityGroup TargetGroup Certificate AppDbSecret DnsRecord"
_LCERTS='aws elbv2 describe-listener-certificates'
_RULES_Q='aws elbv2 describe-rules'
_HEALTH='aws elbv2 describe-target-health'
_SGR='aws ec2 describe-security-group-rules'
_IMPORTS='aws cloudformation list-imports'
_ADMIN='aws cloudformation describe-stacks --stack-name mysecretary-db-admin'
_ARN=arn:aws:acm:ap-southeast-1:123456789012:certificate
_ACM='aws acm describe-certificate --certificate-arn'
_TG=arn:aws:elasticloadbalancing:ap-southeast-1:123456789012:targetgroup/mysecretary/1
_RESOURCES=$'Database\tdb-1\nHttpsListener\tlsn-1\nNeutralCertificate\t'"$_ARN/neutral"$'\nCertificate\t'"$_ARN/old"$'\nDnsRecord\tmysecretary.curryxu.com'
_NOT_IMPORTED="An error occurred (ValidationError) when calling the ListImports operation: Export 'x' is not imported by any stack."

_SAVED_PATH="$PATH"
mkdir "$_RUN_DIR/clock"
cat >"$_RUN_DIR/clock/sleep" <<'STUB'
#!/bin/bash
dir="${FAKE_LOG%/*}"
now=0 step="$1"
[ ! -f "$dir/clock" ] || read -r now <"$dir/clock"
[ ! -f "$dir/step" ] || read -r step <"$dir/step"
echo "$((now + step))" >"$dir/clock"
echo "sleep $1" >>"$FAKE_LOG"
STUB
cat >"$_RUN_DIR/clock/date" <<'STUB'
#!/bin/bash
[ "$*" = +%s ] || exec /bin/date "$@"
now=0
[ ! -f "${FAKE_LOG%/*}/clock" ] || read -r now <"${FAKE_LOG%/*}/clock"
echo "$((1000000 + now))"
STUB
chmod +x "$_RUN_DIR/clock/sleep" "$_RUN_DIR/clock/date"
PATH="$_RUN_DIR/clock:$PATH"

# 执行前后依次读到的“状态 LastUpdatedTime”，最后一个一直返回
_states() {
  local state
  set_resp "$_STATE" "$1"
  shift
  for state in "$@"; do add_resp "$_STATE" "$state"; done
}

_succeeds() { _states $'UPDATE_COMPLETE\tt0' $'UPDATE_COMPLETE\tt1'; }

# 变更清单的一行：动作 逻辑ID [Replacement PolicyAction Scope]
_row() { printf '%s\t%s\t%s\t%s\t%s\n' "$1" "$2" "${3:--}" "${4:--}" "${5:--}"; }

_six_rows() { # 动作 Replacement PolicyAction Scope
  local id
  for id in $_SIX; do _row "$1" "$id" "$2" "$3" "$4"; done
}

# 循环的每一轮清掉日志，免得断言被上一轮满足；清之前先查删栈
_reset_log() {
  assert_not_called 'delete-stack '
  : >"$FAKE_LOG"
}

_shared_case() {
  _reset_log
  set_resp "$_STACKS" UPDATE_COMPLETE
  set_resp 'aws cloudformation validate-template' $'BudgetEmail\tHostedZoneId'
  set_resp 'aws cloudformation create-change-set' arn:fake:changeset
  set_resp 'aws cloudformation wait change-set-create-complete' ''
  set_resp "$_CHANGES" "$(_row Modify HttpsListener False - Properties)"
  set_resp 'aws cloudformation delete-change-set' ''
  set_resp "$_RES" "$_RESOURCES"
  set_resp "$_POLICY" None
  set_resp 'aws cloudformation set-stack-policy' ''
  set_resp 'aws cloudformation execute-change-set' ''
  rm -f "$CASE_DIR/clock" "$CASE_DIR/step"
  _preconditions_met
  _succeeds
}

# 各阶段的前提都满足
_preconditions_met() {
  set_resp "$_STACKS*HttpsListenerArn*" lsn-1
  set_resp "$_STACKS*DbSecurityGroupId*" sg-db
  set_resp "$_STACKS*TaskSecurityGroupId*" sg-task
  set_resp "$_ADMIN" 'Stack with id mysecretary-db-admin does not exist' 254
  set_resp "$_LCERTS" "$_ARN/blog"$'\t'"$_ARN/site"
  set_resp "$_ACM $_ARN/blog" $'ISSUED\tblog.curryxu.com'
  set_resp "$_ACM $_ARN/site" $'ISSUED\tmysecretary.curryxu.com'
  set_resp "$_ACM $_ARN/neutral" $'ISSUED\tshared.curryxu.com'
  set_resp "$_ACM $_ARN/old" $'ISSUED\tmysecretary.curryxu.com'
  set_resp "$_RULES_Q" "$_TG"
  set_resp "$_HEALTH" $'unhealthy\thealthy'
  set_resp "$_SGR" $'sg-other\tsg-task'
  set_resp "$_IMPORTS" "$_NOT_IMPORTED" 254
}

# 前提不满足：说明缺哪项，不建变更集
_unmet() { # 输出里要有的话
  assert_exit "$RC" 1
  assert_contains "$OUT" '前提不满足'
  assert_contains "$OUT" "$1"
  assert_not_called 'create-change-set'
  assert_not_called 'execute-change-set'
  assert_not_called 'set-stack-policy'
}

# 任何用例都不许删栈
_shared_end() {
  assert_not_called 'delete-stack '
  end_case
}

_refused() {
  assert_exit "$RC" 1
  assert_not_called 'execute-change-set'
  assert_not_called 'set-stack-policy'
  assert_called 'delete-change-set'
}

_passed() {
  assert_exit "$RC" 0
  assert_called 'execute-change-set'
}

begin_case "apply u2 恰好一项，输入 yes 后执行"
_shared_case
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_passed
assert_contains "$OUT" '输入 yes 执行：'
assert_contains "$OUT" 'HttpsListener'
assert_called 'ParameterKey=BudgetEmail,UsePreviousValue=true ParameterKey=HostedZoneId,UsePreviousValue=true'
assert_called 'Key=Project,Value=mysecretary'
assert_called '--change-set-type UPDATE'
assert_called "--template-body file://$INFRA_DIR/cfn/shared-u2.yaml"
assert_called '--change-set-name shared-u2-'
assert_line_order 'create-change-set' 'wait change-set-create-complete' 'describe-change-set' \
  'describe-stack-resources' 'get-stack-policy' 'LastUpdatedTime' 'execute-change-set' 'sleep 5' \
  'LastUpdatedTime' 'describe-stack-resources'
assert_not_called 'set-stack-policy'
_shared_end

begin_case "各阶段用对模板"
for _pair in 'apply u1 shared-u1' 'apply u3 shared-u3' 'apply u4 shared' 'apply final shared' \
  'rollback u1 shared-u0' 'rollback u2 shared-u1' 'rollback u3 shared-u2'; do
  set -- $_pair
  _shared_case
  run_cmd bash "$SHARED_SH" "$1" "$2" <<<no
  assert_called "--template-body file://$INFRA_DIR/cfn/$3.yaml"
done
_shared_end

begin_case "输入不是 yes 不执行"
for _answer in no YES '' 'yes please'; do
  _shared_case
  run_cmd bash "$SHARED_SH" apply u2 <<<"$_answer"
  _refused
done
_reset_log
run_cmd bash "$SHARED_SH" apply u2 </dev/null
_refused
_shared_end

begin_case "u2 多一项就拒绝"
_shared_case
set_resp "$_CHANGES" "$(_row Modify HttpsListener False - Properties
  _row Modify Database False - Properties)"
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_refused
assert_contains "$OUT" 'Modify Database'
_shared_end

begin_case "u2 少了该有的一项就拒绝"
_shared_case
set_resp "$_CHANGES" ''
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_refused
assert_contains "$OUT" '缺少'
_shared_end

begin_case "u3、rollback u2、rollback u3 各放行一项"
_shared_case
run_cmd bash "$SHARED_SH" rollback u2 <<<yes
_passed
_shared_case
set_resp "$_CHANGES" "$(_row Modify DbSecurityGroup False - Properties)"
run_cmd bash "$SHARED_SH" apply u3 <<<yes
_passed
_reset_log
_succeeds
run_cmd bash "$SHARED_SH" rollback u3 <<<yes
_passed
_shared_end

begin_case "替换为 True 或 Conditional 拒绝"
for _repl in True Conditional -; do
  for _stage in u2 final; do
    _shared_case
    set_resp "$_CHANGES" "$(_row Modify HttpsListener "$_repl" - Properties)"
    run_cmd bash "$SHARED_SH" apply "$_stage" <<<yes
    _refused
    assert_contains "$OUT" 'Modify HttpsListener'
  done
done
_shared_end

begin_case "Import、Dynamic 等动作拒绝"
for _action in Import Dynamic SyncWithActual; do
  _shared_case
  set_resp "$_CHANGES" "$(_row "$_action" HttpsListener False)"
  run_cmd bash "$SHARED_SH" apply final <<<yes
  _refused
  assert_contains "$OUT" "$_action HttpsListener"
done
_shared_end

begin_case "u4 六项 Retain 通过"
_shared_case
set_resp "$_CHANGES" "$(_six_rows Remove - Retain -)"
run_cmd bash "$SHARED_SH" apply u4 <<<yes
_passed
_shared_end

begin_case "u4 有 Delete 拒绝"
_shared_case
set_resp "$_CHANGES" "$(_six_rows Remove - Retain - | sed '/DnsRecord/s/Retain/Delete/')"
run_cmd bash "$SHARED_SH" apply u4 <<<yes
_refused
assert_contains "$OUT" 'Remove DnsRecord'
_shared_end

begin_case "u4 少一项拒绝"
_shared_case
set_resp "$_CHANGES" "$(_six_rows Remove - Retain - | sed '/AppDbSecret/d')"
run_cmd bash "$SHARED_SH" apply u4 <<<yes
_refused
assert_contains "$OUT" 'Remove AppDbSecret'
_shared_end

begin_case "u1 只有两个新增也通过"
_shared_case
set_resp "$_CHANGES" "$(_row Add NeutralCertificate
  _row Add NeutralDnsRecord)"
run_cmd bash "$SHARED_SH" apply u1 <<<yes
_passed
_shared_end

begin_case "u1 带 DeletionPolicy 改动通过"
_shared_case
set_resp "$_CHANGES" "$(_row Add NeutralCertificate
  _row Add NeutralDnsRecord
  _six_rows Modify False - DeletionPolicy,UpdateReplacePolicy)"
run_cmd bash "$SHARED_SH" apply u1 <<<yes
_passed
_shared_end

begin_case "u1 的 Modify 含 Properties 拒绝"
for _scope in Properties DeletionPolicy,Properties -; do
  _shared_case
  set_resp "$_CHANGES" "$(_row Add NeutralCertificate
    _row Add NeutralDnsRecord
    _row Modify DnsRecord False - "$_scope")"
  run_cmd bash "$SHARED_SH" apply u1 <<<yes
  _refused
  assert_contains "$OUT" 'Modify DnsRecord'
done
_shared_end

begin_case "u1、rollback u1 的策略改动允许没有 Replacement"
_shared_case
set_resp "$_CHANGES" "$(_row Add NeutralCertificate
  _row Add NeutralDnsRecord
  _six_rows Modify - - DeletionPolicy,UpdateReplacePolicy)"
run_cmd bash "$SHARED_SH" apply u1 <<<yes
_passed
_shared_case
set_resp "$_CHANGES" "$(_row Remove NeutralCertificate - Delete
  _row Remove NeutralDnsRecord - Delete
  _six_rows Modify - - DeletionPolicy)"
run_cmd bash "$SHARED_SH" rollback u1 <<<yes
_passed
_shared_end

begin_case "u1 没有 Replacement 时 Scope 必须只有策略"
for _stage in apply rollback; do
  for _case in '- Properties' '- -' '- DeletionPolicy,Properties' 'True DeletionPolicy' 'Conditional DeletionPolicy'; do
    set -- $_case
    _shared_case
    set_resp "$_CHANGES" "$(_row Modify DnsRecord "$1" - "$2")"
    run_cmd bash "$SHARED_SH" "$_stage" u1 <<<yes
    _refused
    assert_contains "$OUT" '不允许的变更：Modify DnsRecord'
  done
done
_shared_end

begin_case "u1 改了六个之外的资源拒绝"
_shared_case
set_resp "$_CHANGES" "$(_row Add NeutralCertificate
  _row Add NeutralDnsRecord
  _row Modify Database False - DeletionPolicy)"
run_cmd bash "$SHARED_SH" apply u1 <<<yes
_refused
assert_contains "$OUT" 'Modify Database'
_shared_end

begin_case "rollback u1 删两个中性资源通过"
_shared_case
set_resp "$_CHANGES" "$(_row Remove NeutralCertificate - Delete
  _row Remove NeutralDnsRecord - Delete
  _six_rows Modify False - DeletionPolicy)"
run_cmd bash "$SHARED_SH" rollback u1 <<<yes
_passed
_shared_end

begin_case "不保留实物的删除拒绝"
for _policy in Delete Snapshot -; do
  _shared_case
  set_resp "$_CHANGES" "$(_row Remove NeutralCertificate - "$_policy")"
  run_cmd bash "$SHARED_SH" apply final <<<yes
  _refused
  assert_contains "$OUT" 'Remove NeutralCertificate'
done
_shared_end

begin_case "final 放行新增、修改和保留的删除"
_shared_case
set_resp "$_CHANGES" "$(_row Add Something
  _row Modify Database False - Properties
  _row Remove Old - Retain)"
run_cmd bash "$SHARED_SH" apply final <<<$'yes\nyes'
_passed
assert_contains "$OUT" '有删除项（移出后实物保留），输入 yes 确认删除：'
assert_contains "$OUT" '输入 yes 执行：'
_shared_end

begin_case "final 的删除项要单独确认，两问都是 yes 才执行"
for _answers in no yes $'yes\nno' $'no\nyes' $'\nyes'; do
  _shared_case
  set_resp "$_CHANGES" "$(_row Remove Old - Retain)"
  run_cmd bash "$SHARED_SH" apply final <<<"$_answers"
  _refused
  assert_contains "$OUT" '输入 yes 确认删除'
done
_shared_end

begin_case "没有删除项时 final 只问一次"
_shared_case
set_resp "$_CHANGES" "$(_row Add Something)"
run_cmd bash "$SHARED_SH" apply final <<<yes
_passed
assert_output_lacks "$OUT" '确认删除'
_shared_end

begin_case "u2 前提满足：只用只读查询，查完才建变更集"
_shared_case
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_passed
assert_line_order "describe-listener-certificates --listener-arn lsn-1" "$_ACM $_ARN/site" \
  'describe-rules --listener-arn lsn-1' "describe-target-health --target-group-arn $_TG" \
  "$_ACM $_ARN/neutral" 'create-change-set'
assert_called 'Certificates[?IsDefault==`false`]'
_shared_end

begin_case "u2 证书列表里没有非默认证书（缺证书，或只有默认那张）"
for _list in '' None; do
  _shared_case
  set_resp "$_LCERTS" "$_list"
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  _unmet '证书列表里没有已签发的 mysecretary.curryxu.com 证书'
done
_shared_end

begin_case "u2 秘书证书域名不对或未签发"
for _info in $'ISSUED\tmysecretary.example.com' $'PENDING_VALIDATION\tmysecretary.curryxu.com'; do
  _shared_case
  set_resp "$_ACM $_ARN/site" "$_info"
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  _unmet '证书列表里没有已签发的 mysecretary.curryxu.com 证书'
done
_shared_end

begin_case "u2 没有秘书的主机名规则"
for _groups in '' None; do
  _shared_case
  set_resp "$_RULES_Q" "$_groups"
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  _unmet '主机名规则'
done
_shared_end

begin_case "u2 目标不健康"
for _states in '' None unhealthy $'initial\tdraining\tunhealthy'; do
  _shared_case
  set_resp "$_HEALTH" "$_states"
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  _unmet '没有健康的目标'
done
_shared_end

begin_case "u2 中性证书未签发或栈里没有"
_shared_case
set_resp "$_ACM $_ARN/neutral" $'PENDING_VALIDATION\tshared.curryxu.com'
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_unmet '证书 NeutralCertificate 不是 ISSUED'
_shared_case
set_resp "$_RES" $'Database\tdb-1'
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_unmet '栈里没有资源 NeutralCertificate'
_shared_end

begin_case "u2 任一查询失败都算不满足"
for _query in "$_STACKS*HttpsListenerArn*" "$_LCERTS" "$_ACM $_ARN/site" "$_HEALTH" "$_RES" "$_ACM $_ARN/neutral"; do
  _shared_case
  set_resp "$_query" 'boom' 255
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  _unmet '读不到'
done
_shared_end

begin_case "规则查询出错时不回显响应，不查别的条件"
_shared_case
set_resp "$_RULES_Q" 'fake-origin-secret' 255
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_unmet '读不到监听器规则'
assert_output_lacks "$OUT" 'fake-origin-secret'
assert_not_called 'fake-origin-secret'
assert_not_called 'HttpHeaderConfig'
_shared_end

begin_case "u3 临时规则在才执行"
_shared_case
set_resp "$_CHANGES" "$(_row Modify DbSecurityGroup False - Properties)"
run_cmd bash "$SHARED_SH" apply u3 <<<yes
_passed
assert_line_order 'describe-security-group-rules --filters Name=group-id,Values=sg-db' 'create-change-set'
_shared_end

begin_case "u3 没有临时规则（含只有内联规则）"
for _sources in '' None sg-other; do
  _shared_case
  set_resp "$_SGR" "$_sources"
  run_cmd bash "$SHARED_SH" apply u3 <<<yes
  _unmet '临时规则'
done
_shared_end

begin_case "u3 查询失败算不满足"
for _query in "$_STACKS*DbSecurityGroupId*" "$_STACKS*TaskSecurityGroupId*" "$_SGR"; do
  _shared_case
  set_resp "$_query" 'boom' 255
  run_cmd bash "$SHARED_SH" apply u3 <<<yes
  _unmet '读不到'
done
_shared_end

begin_case "rollback u2 旧证书要还有效"
_shared_case
run_cmd bash "$SHARED_SH" rollback u2 <<<yes
_passed
assert_line_order "$_ACM $_ARN/old" 'create-change-set'
_shared_case
set_resp "$_ACM $_ARN/old" $'EXPIRED\tmysecretary.curryxu.com'
run_cmd bash "$SHARED_SH" rollback u2 <<<yes
_unmet '证书 Certificate 不是 ISSUED'
_shared_case
set_resp "$_ACM $_ARN/old" 'boom' 255
run_cmd bash "$SHARED_SH" rollback u2 <<<yes
_unmet '读不到证书 Certificate'
_shared_end

begin_case "u4 db-admin 没了、四个导出没人引用才执行"
_shared_case
set_resp "$_CHANGES" "$(_six_rows Remove - Retain -)"
run_cmd bash "$SHARED_SH" apply u4 <<<yes
_passed
assert_line_order "$_ADMIN" \
  'list-imports --export-name mysecretary-base-RepositoryUri' \
  'list-imports --export-name mysecretary-base-TargetGroupArn' \
  'list-imports --export-name mysecretary-base-TaskSecurityGroupId' \
  'list-imports --export-name mysecretary-base-AppDbSecretArn' 'create-change-set'
_shared_end

begin_case "u4 db-admin 栈还在或查不到状态"
_shared_case
set_resp "$_ADMIN" CREATE_COMPLETE
run_cmd bash "$SHARED_SH" apply u4 <<<yes
_unmet 'mysecretary-db-admin'
_shared_case
set_resp "$_ADMIN" 'boom' 255
run_cmd bash "$SHARED_SH" apply u4 <<<yes
_unmet 'mysecretary-db-admin'
_shared_end

begin_case "u4 导出仍被引用、查询报别的错、或没有报错"
for _name in RepositoryUri TargetGroupArn TaskSecurityGroupId AppDbSecretArn; do
  _shared_case
  set_resp "$_IMPORTS --export-name mysecretary-base-$_name" mysecretary-app
  run_cmd bash "$SHARED_SH" apply u4 <<<yes
  _unmet "mysecretary-base-$_name"
  assert_contains "$OUT" 'mysecretary-app'
done
_shared_case
set_resp "$_IMPORTS" 'AccessDenied owner@example.com' 254
run_cmd bash "$SHARED_SH" apply u4 <<<yes
_unmet 'AccessDenied ***'
assert_output_lacks "$OUT" 'owner@example.com'
_shared_case
set_resp "$_IMPORTS" ''
run_cmd bash "$SHARED_SH" apply u4 <<<yes
_unmet 'mysecretary-base-RepositoryUri'
_shared_end

begin_case "final 在栈里还有 TargetGroup 时不建变更集"
_shared_case
set_resp "$_RES" $'Database\tdb-1\nTargetGroup\ttg-1'
run_cmd bash "$SHARED_SH" apply final <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" 'TargetGroup'
assert_not_called 'create-change-set'
_shared_end

begin_case "栈状态不对时停下，什么都不改"
for _status in ROLLBACK_COMPLETE UPDATE_ROLLBACK_FAILED UPDATE_IN_PROGRESS \
  UPDATE_COMPLETE_CLEANUP_IN_PROGRESS REVIEW_IN_PROGRESS; do
  _shared_case
  set_resp "$_STACKS" "$_status"
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  assert_exit "$RC" 1
  assert_contains "$OUT" "$_status"
  assert_not_called 'create-change-set'
  assert_not_called 'execute-change-set'
  assert_not_called 'set-stack-policy'
done
_reset_log
set_resp "$_STACKS" 'Stack with id mysecretary-base does not exist' 254
run_cmd bash "$SHARED_SH" apply u2 <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" 'NONE'
assert_not_called 'create-change-set'
assert_not_called 'execute-change-set'
assert_not_called 'set-stack-policy'
_shared_end

begin_case "可接受的栈状态"
for _status in CREATE_COMPLETE UPDATE_ROLLBACK_COMPLETE IMPORT_COMPLETE IMPORT_ROLLBACK_COMPLETE; do
  _shared_case
  set_resp "$_STACKS" "$_status"
  _succeeds
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  _passed
done
_shared_end

begin_case "空变更集退出 0"
for _reason in "The submitted information didn't contain changes. Submit different information." \
  'No updates are to be performed.'; do
  _shared_case
  set_resp 'aws cloudformation wait change-set-create-complete' 'Waiter failed' 255
  set_resp "$_STATUS" "FAILED"$'\t'"$_reason"
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  assert_exit "$RC" 0
  assert_contains "$OUT" '变更集为空'
  assert_called 'delete-change-set'
  assert_not_called 'execute-change-set'
  assert_not_called 'set-stack-policy'
done
_shared_end

begin_case "变更集生成失败：打印理由，删掉，非零退出，邮箱被替换"
_shared_case
set_resp 'aws cloudformation wait change-set-create-complete' 'Waiter failed' 255
set_resp "$_STATUS" $'FAILED\tbad value owner@example.com'
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_refused
assert_contains "$OUT" 'bad value ***'
assert_output_lacks "$OUT" 'owner@example.com'
_shared_end

begin_case "apply final 空变更集且锁着：放开再收回"
_shared_case
set_resp 'aws cloudformation wait change-set-create-complete' 'Waiter failed' 255
set_resp "$_STATUS" $'FAILED\tNo updates are to be performed.'
set_resp "$_POLICY" "$_DENY"
run_cmd bash "$SHARED_SH" apply final
assert_exit "$RC" 0
assert_contains "$OUT" '栈策略放开并收回正常'
assert_line_order "--stack-policy-body $_ALLOW" "--stack-policy-body $_DENY"
assert_not_called 'execute-change-set'
_shared_end

begin_case "建了变更集但没执行就退出：删掉"
for _step in "$_RES" "$_POLICY"; do
  _shared_case
  # 前提检查先读过一次资源，让建变更集之后的那次失败
  [ "$_step" != "$_RES" ] || set_resp "$_step" "$_RESOURCES"
  [ "$_step" != "$_RES" ] || add_resp "$_step" 'boom' 255
  [ "$_step" = "$_RES" ] || set_resp "$_step" 'boom' 255
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  _refused
  assert_line_order 'create-change-set' 'delete-change-set --stack-name mysecretary-base --change-set-name shared-u2-'
done
_shared_case
set_resp "$_CHANGES" 'boom' 255
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_refused
_shared_end

begin_case "执行过的变更集不删"
_shared_case
set_resp 'aws cloudformation execute-change-set' 'boom' 255
run_cmd bash "$SHARED_SH" apply u2 <<<yes
assert_exit "$RC" 1
assert_not_called 'delete-change-set'
_shared_end

begin_case "资源变更清单为空时先说明再问"
for _rows in '' None; do
  _shared_case
  set_resp "$_CHANGES" "$_rows"
  run_cmd bash "$SHARED_SH" apply final <<<no
  _refused
  assert_contains "$OUT" '没有资源变更'
  assert_contains "$OUT" '输出（Outputs）'
  assert_contains "$OUT" '输入 yes 执行：'
  assert_output_lacks "$OUT" '不允许的变更'
done
_shared_end

begin_case "锁着时先放开、执行后收回"
_shared_case
set_resp "$_POLICY" "$_DENY"
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_passed
assert_line_order 'describe-stack-resources' 'get-stack-policy' "--stack-policy-body $_ALLOW" \
  'execute-change-set' 'LastUpdatedTime' "--stack-policy-body $_DENY"
_shared_end

begin_case "执行失败也收回"
for _step in execute rollback; do
  _shared_case
  set_resp "$_POLICY" "$_DENY"
  [ "$_step" != execute ] || set_resp 'aws cloudformation execute-change-set' 'boom' 255
  [ "$_step" != rollback ] || _states $'UPDATE_COMPLETE\tt0' $'UPDATE_ROLLBACK_IN_PROGRESS\tt1'
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  assert_exit "$RC" 1
  assert_contains "$OUT" 'describe-stack-events'
  assert_contains "$OUT" '更新可能仍在进行'
  assert_contains "$OUT" 'describe-stacks --stack-name mysecretary-base --region ap-southeast-1'
  [ "$_step" != rollback ] ||
    assert_contains "$OUT" 'describe-stack-events --stack-name mysecretary-base --region ap-southeast-1'
  assert_line_order "$_ALLOW" 'execute-change-set' "$_DENY"
done
_shared_end

# 在伪终端里跑，每出现一个标记文件敲一次 Ctrl-C。参数：标记文件（多个用 : 隔开）命令…
_CTRL_C='import os, pty, signal, sys, time
pid, fd = pty.fork()
if pid == 0:
    # Python 忽略 SIGPIPE 并会传给子进程，这里还原成终端里的样子
    signal.signal(signal.SIGPIPE, signal.SIG_DFL)
    os.execvp(sys.argv[2], sys.argv[2:])
os.write(fd, b"yes\n")
for marker in sys.argv[1].split(":"):
    for _ in range(600):
        if os.path.exists(marker):
            break
        time.sleep(0.1)
    os.write(fd, b"\x03")
out = b""
try:
    while True:
        chunk = os.read(fd, 4096)
        if not chunk:
            break
        out += chunk
except OSError:
    pass
status = os.waitpid(pid, 0)[1]
sys.stdout.write(out.decode("utf-8", "replace"))
sys.exit(0 if status == 0 else 1)'

# 等栈时像 AWS CLI 那样接住 Ctrl-C 退出 130。收回时写一行 stderr：
# 邮箱过滤器要是先被信号杀掉，写这一行会收到 SIGPIPE，收回就做不成。
# 有 $CASE_DIR/slow 时收回要花 2 秒，期间再来一次 Ctrl-C 会杀掉它（记不进日志）
_interrupt_stub() {
  mkdir "$CASE_DIR/bin"
  cat >"$CASE_DIR/bin/aws" <<STUB
#!/bin/bash
case "\$*" in
  *execute-change-set*) : >"$CASE_DIR/executed" ;;
  *LastUpdatedTime*)
    if [ -f "$CASE_DIR/executed" ]; then
      "$TESTS_DIR/fakes/aws" "\$@"
      trap 'exit 130' INT
      : >"$CASE_DIR/waiting"
      /bin/sleep 20
      exit 0
    fi
    ;;
  *set-stack-policy*'"Deny"'*)
    if [ -f "$CASE_DIR/slow" ]; then
      : >"$CASE_DIR/relocking"
      /bin/sleep 2
    fi
    # 放在等待之后：终端收到 Ctrl-C 会丢掉还没读走的输出
    echo 'CLI warning' >&2
    ;;
esac
exec "$TESTS_DIR/fakes/aws" "\$@"
STUB
  chmod +x "$CASE_DIR/bin/aws"
}

_interrupted() { # 标记文件
  run_cmd env PATH="$CASE_DIR/bin:$PATH" python3 -c "$_CTRL_C" "$1" bash "$SHARED_SH" apply u2
  assert_exit "$RC" 1
  assert_line_order "$_ALLOW" 'execute-change-set' 'LastUpdatedTime' "$_DENY"
  assert_contains "$OUT" 'CLI warning'
  assert_contains "$OUT" '更新可能仍在进行'
}

begin_case "中断也收回"
_shared_case
set_resp "$_POLICY" "$_DENY"
_interrupt_stub
_interrupted "$CASE_DIR/waiting"
_shared_end

begin_case "收回时再按一次 Ctrl-C 也收得回"
_shared_case
set_resp "$_POLICY" "$_DENY"
_interrupt_stub
: >"$CASE_DIR/slow"
_interrupted "$CASE_DIR/waiting:$CASE_DIR/relocking"
_shared_end

begin_case "收不回栈策略时报出来并非零退出"
_shared_case
set_resp "$_POLICY" "$_DENY"
add_resp 'aws cloudformation set-stack-policy' 'boom' 255
run_cmd bash "$SHARED_SH" apply u2 <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" 'shared.sh lock'
_shared_end

begin_case "物理 ID 变了报错"
_shared_case
add_resp "$_RES" "$_RESOURCES"
add_resp "$_RES" $'Database\tdb-2\nHttpsListener\tlsn-1'
run_cmd bash "$SHARED_SH" apply u2 <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" 'Database'
assert_contains "$OUT" 'db-2'
assert_output_lacks "$OUT" 'lsn-1'
_shared_end

begin_case "增删的资源不算物理 ID 变化"
_shared_case
add_resp "$_RES" "$_RESOURCES"
add_resp "$_RES" "$_RESOURCES"$'\nNewOne\tn-1'
run_cmd bash "$SHARED_SH" apply u2 <<<yes
assert_exit "$RC" 0
_shared_end

# 按调用次数数日志里含子串的行
_count() {
  local line n=0
  while IFS= read -r line; do
    case "$line" in *"$1"*) n=$((n + 1)) ;; esac
  done <"$FAKE_LOG"
  echo "$n"
}

begin_case "等更新：清理阶段继续等，完成才算成功，每次打一行进度"
_shared_case
_states $'UPDATE_COMPLETE\tt0' $'UPDATE_IN_PROGRESS\tt1' $'UPDATE_COMPLETE_CLEANUP_IN_PROGRESS\tt1' \
  $'UPDATE_COMPLETE\tt1'
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_passed
assert_contains "$OUT" 'UPDATE_IN_PROGRESS（已 5 秒）'
assert_contains "$OUT" 'UPDATE_COMPLETE_CLEANUP_IN_PROGRESS（已 10 秒）'
assert_contains "$OUT" 'UPDATE_COMPLETE（已 15 秒）'
assert_not_called 'wait stack-update-complete'
assert_called 'Stacks[0].[StackStatus,LastUpdatedTime]'
_shared_end

begin_case "刚执行完读到的旧状态不算结果"
for _old in UPDATE_COMPLETE UPDATE_ROLLBACK_COMPLETE IMPORT_COMPLETE; do
  _shared_case
  _states "$_old"$'\tt0' "$_old"$'\tt0' "$_old"$'\tt0' $'UPDATE_COMPLETE\tt1'
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  _passed
  [ "$(_count LastUpdatedTime)" -eq 4 ] || _fail "旧状态被当成了结果"
done
# 从没更新过的栈没有 LastUpdatedTime
_shared_case
_states $'CREATE_COMPLETE\tNone' $'CREATE_COMPLETE\tNone' $'UPDATE_COMPLETE\tt1'
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_passed
[ "$(_count LastUpdatedTime)" -eq 3 ] || _fail "旧状态被当成了结果"
# 见过进行中就说明开始了，不再看时间
_shared_case
_states $'UPDATE_COMPLETE\tt0' $'UPDATE_IN_PROGRESS\tt0' $'UPDATE_COMPLETE\tt0'
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_passed
_shared_end

begin_case "查状态失败不等于更新失败，继续等"
_shared_case
_states $'UPDATE_COMPLETE\tt0'
add_resp "$_STATE" 'boom' 255
add_resp "$_STATE" $'UPDATE_COMPLETE\tt1'
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_passed
assert_contains "$OUT" '查询栈状态失败'
_shared_end

begin_case "执行前读不到状态就不执行"
_shared_case
set_resp "$_STATE" 'boom' 255
run_cmd bash "$SHARED_SH" apply u2 <<<yes
_refused
_shared_end

begin_case "回滚或失败状态立即判失败"
for _status in UPDATE_ROLLBACK_IN_PROGRESS UPDATE_ROLLBACK_COMPLETE_CLEANUP_IN_PROGRESS \
  UPDATE_ROLLBACK_COMPLETE UPDATE_ROLLBACK_FAILED UPDATE_FAILED; do
  _shared_case
  set_resp "$_POLICY" "$_DENY"
  _states $'UPDATE_COMPLETE\tt0' "$_status"$'\tt1'
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  assert_exit "$RC" 1
  assert_contains "$OUT" "更新失败，栈状态 $_status"
  assert_contains "$OUT" 'describe-stack-events'
  assert_line_order 'execute-change-set' "$_DENY"
  [ "$(_count LastUpdatedTime)" -eq 2 ] || _fail "没有立即停下"
  assert_not_called 'cancel-update-stack'
done
_shared_end

# 超时：只收回栈策略、报告，别的什么都不做。参数：动词 阶段 限时秒 变更清单
_times_out() {
  _shared_case
  set_resp "$_CHANGES" "$4"
  set_resp "$_POLICY" "$_DENY"
  _states $'UPDATE_COMPLETE\tt0' $'UPDATE_IN_PROGRESS\tt1'
  echo 60 >"$CASE_DIR/step"
  run_cmd bash "$SHARED_SH" "$1" "$2" <<<$'yes\nyes'
  assert_exit "$RC" 1
  assert_contains "$OUT" "UPDATE_IN_PROGRESS（已 $3 秒）"
  assert_output_lacks "$OUT" "已 $(($3 + 60)) 秒"
  assert_contains "$OUT" "超过 $3 秒"
  assert_contains "$OUT" 'describe-stacks --stack-name mysecretary-base --region ap-southeast-1'
  assert_contains "$OUT" 'describe-stack-events --stack-name mysecretary-base --region ap-southeast-1'
  assert_contains "$OUT" '更新可能仍在进行'
  assert_contains "$OUT" '更新结束前建不了变更集'
  assert_line_order "$_ALLOW" 'execute-change-set' 'sleep 5' "$_DENY"
  [ "$(_count execute-change-set)" -eq 1 ] || _fail "超时后又执行了"
  [ "$(_count create-change-set)" -eq 1 ] || _fail "超时后又建了变更集"
  assert_not_called 'cancel-update-stack'
  assert_not_called 'continue-update-rollback'
  assert_not_called 'delete-change-set'
}

begin_case "apply u2 最多等 3 分钟，给出退回的两条路"
_times_out apply u2 180 "$(_row Modify HttpsListener False - Properties)"
assert_contains "$OUT" 'shared.sh rollback u2'
assert_contains "$OUT" 'aws cloudformation cancel-update-stack --stack-name mysecretary-base --region ap-southeast-1'
assert_contains "$OUT" '不用再 rollback u2'
_shared_end

begin_case "rollback u2 最多等 3 分钟，不建议取消"
_times_out rollback u2 180 "$(_row Modify HttpsListener False - Properties)"
assert_contains "$OUT" '不要取消'
assert_output_lacks "$OUT" 'cancel-update-stack'
_shared_end

begin_case "其他阶段最多等 20 分钟"
_times_out apply u1 1200 "$(_row Add NeutralCertificate
  _row Add NeutralDnsRecord)"
assert_output_lacks "$OUT" 'cancel-update-stack'
_times_out apply u3 1200 "$(_row Modify DbSecurityGroup False - Properties)"
_times_out apply u4 1200 "$(_six_rows Remove - Retain -)"
_times_out apply final 1200 "$(_row Add Something)"
_times_out rollback u1 1200 "$(_row Remove NeutralCertificate - Delete
  _row Remove NeutralDnsRecord - Delete)"
_times_out rollback u3 1200 "$(_row Modify DbSecurityGroup False - Properties)"
assert_output_lacks "$OUT" 'cancel-update-stack'
_shared_end

begin_case "状态查询只试一次、超时短，别的调用不变"
_shared_case
mkdir "$CASE_DIR/bin"
cat >"$CASE_DIR/bin/aws" <<STUB
#!/bin/bash
echo "\${AWS_MAX_ATTEMPTS:-unset} \$*" >>"$CASE_DIR/attempts"
exec "$TESTS_DIR/fakes/aws" "\$@"
STUB
chmod +x "$CASE_DIR/bin/aws"
run_cmd env -u AWS_MAX_ATTEMPTS PATH="$CASE_DIR/bin:$PATH" bash "$SHARED_SH" apply u2 <<<yes
_passed
_polls=0
while IFS= read -r _line; do
  case "$_line" in
    *LastUpdatedTime*)
      _polls=$((_polls + 1))
      case "$_line" in
        "1 "*"--cli-connect-timeout 5 --cli-read-timeout 10") ;;
        *) _fail "状态查询的重试或超时不对：$_line" ;;
      esac
      ;;
    "unset "*"--cli-connect-timeout 10 --cli-read-timeout 60") ;;
    *) _fail "别的调用变了：$_line" ;;
  esac
done <"$CASE_DIR/attempts"
[ "$_polls" -eq 2 ] || _fail "状态查询次数 $_polls"
_shared_end

begin_case "状态为空或缺 LastUpdatedTime 按查询失败算"
for _bad in '' None $'None\tNone' UPDATE_COMPLETE $'UPDATE_COMPLETE\tNone' $'\tt1'; do
  _shared_case
  _states $'UPDATE_COMPLETE\tt0' "$_bad" $'UPDATE_COMPLETE\tt1'
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  _passed
  assert_contains "$OUT" '查询栈状态失败'
  [ "$(_count LastUpdatedTime)" -eq 3 ] || _fail "不完整的结果被当成了结果：$_bad"
done
# 执行前读到不完整的结果就不执行
for _bad in '' None UPDATE_COMPLETE; do
  _shared_case
  _states "$_bad"
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  _refused
  assert_contains "$OUT" '读不到栈状态'
done
_shared_end

# stderr 接管道时，进度要在脚本结束前就读得到。第三次状态查询卡住，读到进度才放行
_LIVE='import os, select, subprocess, sys, time
release = sys.argv[1]
proc = subprocess.Popen(sys.argv[2:], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
proc.stdin.write(b"yes\n")
proc.stdin.close()
seen, deadline = b"", time.time() + 20
wanted = "UPDATE_IN_PROGRESS".encode()
while wanted not in seen and time.time() < deadline:
    if select.select([proc.stderr], [], [], 0.1)[0]:
        chunk = os.read(proc.stderr.fileno(), 4096)
        if not chunk:
            break
        seen += chunk
live = wanted in seen and proc.poll() is None
open(release, "w").close()
proc.stderr.read()
proc.wait()
print("live" if live else "buffered", proc.returncode)'

begin_case "进度经管道实时输出"
_shared_case
_states $'UPDATE_COMPLETE\tt0' $'UPDATE_IN_PROGRESS\tt1' $'UPDATE_COMPLETE\tt1'
mkdir "$CASE_DIR/bin"
cat >"$CASE_DIR/bin/aws" <<STUB
#!/bin/bash
case "\$*" in
  *LastUpdatedTime*)
    echo >>"$CASE_DIR/polls"
    if [ "\$(wc -l <"$CASE_DIR/polls")" -eq 3 ]; then
      for _ in \$(seq 300); do
        [ ! -f "$CASE_DIR/release" ] || break
        /bin/sleep 0.1
      done
    fi
    ;;
esac
exec "$TESTS_DIR/fakes/aws" "\$@"
STUB
chmod +x "$CASE_DIR/bin/aws"
run_cmd env PATH="$CASE_DIR/bin:$PATH" python3 -c "$_LIVE" "$CASE_DIR/release" bash "$SHARED_SH" apply u2
assert_exit "$RC" 0
assert_contains "$OUT" 'live 0'
_shared_end

begin_case "lock 设拒绝策略"
_shared_case
set_resp "$_POLICY" "$_DENY"
run_cmd bash "$SHARED_SH" lock
assert_exit "$RC" 0
assert_called "set-stack-policy --stack-name mysecretary-base --stack-policy-body $_DENY"
assert_line_order 'set-stack-policy' 'get-stack-policy'
_shared_end

begin_case "lock 读回没有 Deny 就失败"
_shared_case
run_cmd bash "$SHARED_SH" lock
assert_exit "$RC" 1
_shared_end

# 线上模板：注释丢掉、非 ASCII 变 ?，和 CloudFormation 存下来的样子一样
_live_template() {
  python3 -c 'import re, sys
text = open(sys.argv[1], encoding="utf-8").read()
text = re.sub(r"[^\x00-\x7f]", "?", text)
print("# other comment\n" + "\n".join(l + "  " for l in text.splitlines() if not l.lstrip().startswith("#")))' "$1"
}

begin_case "compare 只有注释和中文不同算一致"
set_resp 'aws cloudformation get-template' "$(_live_template "$INFRA_DIR/cfn/shared.yaml")"
run_cmd env LC_ALL=C bash "$SHARED_SH" compare
assert_exit "$RC" 0
assert_contains "$OUT" '一致'
assert_called 'get-template --stack-name mysecretary-base --template-stage Original'
set_resp 'aws cloudformation get-template' "$(_live_template "$INFRA_DIR/cfn/shared-u0.yaml")"
run_cmd bash "$SHARED_SH" compare u0
assert_exit "$RC" 0
_shared_end

begin_case "compare 描述里 ASCII 改一个字报不一致"
_live="$(_live_template "$INFRA_DIR/cfn/shared.yaml")"
_changed="${_live/HTTP_301/HTTP_302}"
[ "$_changed" != "$_live" ] || _fail "样例没有改到"
set_resp 'aws cloudformation get-template' "$_changed"
run_cmd bash "$SHARED_SH" compare final
assert_exit "$RC" 1
assert_contains "$OUT" 'HTTP_302'
assert_output_lacks "$OUT" '一致：'
_shared_end

# ---------------------------------------------------------------- 退回步 9

_SECRET=arn:aws:secretsmanager:ap-southeast-1:123456789012:secret:mysecretary/app-db-abc123
# 步 9 之后共用栈里的样子，和 rollback u4 导回之后的样子
_FINAL=$'Database\tdb-1\nHttpsListener\tlsn-1\nNeutralCertificate\t'"$_ARN/neutral"
_BACK="$_FINAL"$'\nRepository\tmysecretary-backend\nTaskSecurityGroup\tsg-task\nTargetGroup\t'"$_TG"$'\nAppDbSecret\t'"$_SECRET"
_SITE_RES='aws cloudformation describe-stack-resources --stack-name mysecretary-site'
_SITE='aws cloudformation describe-stacks --stack-name mysecretary-site'
_SITE_OWN=$'Certificate\t'"$_ARN/site"$'\nHostRule\trule-1\nDbIngress\tingress-1'
_PARAM_KEYS='aws cloudformation describe-stacks*Stacks\[0\].Parameters\[\].ParameterKey*'
_VPC="aws cloudformation describe-stacks*ParameterKey=='VpcId'*"
_REPO='aws ecr describe-repositories'
_TGS='aws elbv2 describe-target-groups'
_SEC='aws secretsmanager describe-secret'
_SGS='aws ec2 describe-security-groups'
_IMPORT_ROWS="$(for _id in Repository TaskSecurityGroup TargetGroup AppDbSecret; do _row Import "$_id"; done)"

# 栈里的资源换成给定清单；秘书栈的应答要在它之后定义才能优先
_stack_has() {
  set_resp "$_RES" "$1"
  set_resp "$_SITE_RES" "$_SITE_OWN"
}

_lookups() {
  _shared_case
  set_resp 'aws cloudformation validate-template' $'BudgetEmail\tHostedZoneId\tContainerPort'
  set_resp "$_PARAM_KEYS" $'BudgetEmail\tHostedZoneId'
  set_resp "$_VPC" vpc-1
  set_resp "$_SITE" UPDATE_COMPLETE
  set_resp "$_REPO" mysecretary-backend
  set_resp "$_TGS" "$_TG"
  set_resp "$_SEC" "$_SECRET"$'\t-'
  set_resp "$_SGS" sg-task
}

# 步 9 之后、mysecretary-site 里没有那 4 个。栈资源依次读到：前提、导入前、导入后（之后一直是它）
_u4_case() {
  _lookups
  set_resp "$_CHANGES" "$_IMPORT_ROWS"
  add_resp "$_CHANGES" ''
  _stack_has "$_FINAL"
  add_resp "$_RES" "$_FINAL"
  add_resp "$_RES" "$_BACK"
  _states $'UPDATE_COMPLETE\tt0' $'IMPORT_COMPLETE\tt1' $'IMPORT_COMPLETE\tt1' $'UPDATE_COMPLETE\tt2'
}

# 第一步做完了：4 个资源已经在栈里
_u4_imported_case() {
  _lookups
  set_resp "$_CHANGES" ''
  _stack_has "$_BACK"
}

_executed() { # 次数
  [ "$(_count execute-change-set)" -eq "$1" ] || _fail "执行次数 $(_count execute-change-set)，应为 $1"
}

begin_case "rollback u4：先导入 4 个，再补输出，各问一次 yes"
_u4_case
run_cmd bash "$SHARED_SH" rollback u4 <<<$'yes\nyes'
assert_exit "$RC" 0
_executed 2
assert_contains "$OUT" '第 1 步：导入 4 个资源'
assert_contains "$OUT" '第 2 步：补 4 个输出'
assert_contains "$OUT" 'rollback u4 完成'
assert_line_order 'describe-repositories --repository-names mysecretary-backend' \
  'describe-target-groups --names mysecretary-tg' 'describe-secret --secret-id mysecretary/app-db' \
  'describe-security-groups --filters' 'describe-stack-resources --stack-name mysecretary-site' \
  '--change-set-type IMPORT' 'execute-change-set' '--change-set-type UPDATE' 'execute-change-set'
assert_called '"Name":"description","Values":["Backend tasks - app port from the load balancer only (tasks have a public IP but no open inbound)"]'
assert_called '"Name":"vpc-id","Values":["vpc-1"]'
_import_call="" _update_call=""
while IFS= read -r _line; do
  case "$_line" in
    *'create-change-set'*'--change-set-type IMPORT'*) _import_call="$_line" ;;
    *'create-change-set'*'--change-set-type UPDATE'*) _update_call="$_line" ;;
  esac
done <"$FAKE_LOG"
assert_contains "$_import_call" "--template-body file://$INFRA_DIR/cfn/shared-u4i.yaml"
assert_contains "$_import_call" '--change-set-name shared-u4-import-'
assert_contains "$_import_call" '--resources-to-import file://'
# 导入时不能改栈标签；ContainerPort 是新参数，用模板默认值
assert_output_lacks "$_import_call" '--tags'
assert_output_lacks "$_import_call" 'ContainerPort'
assert_contains "$_import_call" 'ParameterKey=BudgetEmail,UsePreviousValue=true ParameterKey=HostedZoneId,UsePreviousValue=true'
assert_contains "$_update_call" "--template-body file://$INFRA_DIR/cfn/shared-u3r.yaml"
assert_contains "$_update_call" 'ParameterKey=ContainerPort,UsePreviousValue=true'
assert_contains "$_update_call" 'Key=Project,Value=mysecretary'
_list=""
for _file in "$FAKE_FILES"/*import.json; do _list="$(cat "$_file")"; done
python3 -I -c 'import json, sys
got = {(r["LogicalResourceId"], r["ResourceType"]): r["ResourceIdentifier"] for r in json.loads(sys.argv[1])}
tg, secret = sys.argv[2], sys.argv[3]
assert got == {
    ("Repository", "AWS::ECR::Repository"): {"RepositoryName": "mysecretary-backend"},
    ("TaskSecurityGroup", "AWS::EC2::SecurityGroup"): {"Id": "sg-task"},
    ("TargetGroup", "AWS::ElasticLoadBalancingV2::TargetGroup"): {"TargetGroupArn": tg},
    ("AppDbSecret", "AWS::SecretsManager::Secret"): {"Id": secret},
}, got' "$_list" "$_TG" "$_SECRET" || _fail "导入清单不对：$_list"
_shared_end

begin_case "rollback u4 导入清单不是恰好 4 个 Import 就拒绝"
for _rows in "$(printf '%s\n' "$_IMPORT_ROWS" | sed '/AppDbSecret/d')" \
  "$_IMPORT_ROWS"$'\n'"$(_row Import Database)" \
  "$_IMPORT_ROWS"$'\n'"$(_row Modify HttpsListener False - Properties)" \
  "${_IMPORT_ROWS/Import/Add}" ''; do
  _u4_case
  set_resp "$_CHANGES" "$_rows"
  run_cmd bash "$SHARED_SH" rollback u4 <<<$'yes\nyes'
  _refused
done
_shared_end

begin_case "rollback u4 第 2 步有资源变更就拒绝"
for _extra in "$(_row Modify HttpsListener False - Properties)" "$(_row Import TargetGroup)"; do
  _u4_case
  set_resp "$_CHANGES" "$_IMPORT_ROWS"
  add_resp "$_CHANGES" "$_extra"
  run_cmd bash "$SHARED_SH" rollback u4 <<<$'yes\nyes'
  assert_exit "$RC" 1
  _executed 1
  assert_called 'delete-change-set --stack-name mysecretary-base --change-set-name shared-u4-'
done
_shared_end

begin_case "rollback u4 哪一问不是 yes 就停在哪"
_u4_case
run_cmd bash "$SHARED_SH" rollback u4 <<<no
_refused
_u4_case
run_cmd bash "$SHARED_SH" rollback u4 <<<$'yes\nno'
assert_exit "$RC" 1
_executed 1
_shared_end

begin_case "rollback u4 第一步做完后重跑只做第二步"
_u4_imported_case
run_cmd bash "$SHARED_SH" rollback u4 <<<yes
assert_exit "$RC" 0
_executed 1
assert_not_called '--change-set-type IMPORT'
assert_called "--template-body file://$INFRA_DIR/cfn/shared-u3r.yaml"
assert_contains "$OUT" '跳过第 1 步'
_shared_end

begin_case "rollback u4 输出也补过了再跑：空变更集"
_u4_imported_case
set_resp 'aws cloudformation wait change-set-create-complete' 'Waiter failed' 255
set_resp "$_STATUS" $'FAILED\tNo updates are to be performed.'
run_cmd bash "$SHARED_SH" rollback u4
assert_exit "$RC" 0
assert_contains "$OUT" '变更集为空'
assert_not_called 'execute-change-set'
_shared_end

begin_case "rollback u4 导入变更集为空按失败算"
_u4_case
set_resp 'aws cloudformation wait change-set-create-complete' 'Waiter failed' 255
set_resp "$_STATUS" $'FAILED\tNo updates are to be performed.'
run_cmd bash "$SHARED_SH" rollback u4 <<<$'yes\nyes'
_refused
assert_contains "$OUT" '变更集生成失败'
_shared_end

begin_case "rollback u4 步 9 还没做、4 个只在一部分、读不到资源"
_u4_case
_stack_has "$_RESOURCES"
run_cmd bash "$SHARED_SH" rollback u4 <<<yes
_unmet '步 9（apply u4）没做过'
_u4_case
_stack_has "$_FINAL"$'\nTargetGroup\t'"$_TG"
run_cmd bash "$SHARED_SH" rollback u4 <<<yes
_unmet '只有一部分'
_u4_case
set_resp "$_RES" boom 255
run_cmd bash "$SHARED_SH" rollback u4 <<<yes
_unmet '读不到栈里的资源'
_shared_end

begin_case "rollback u4 mysecretary-site 还管着就停"
for _own in $'Repository\tsomething' $'TaskSecurityGroup\tsg-x' $'TargetGroup\tx' $'AppDbSecret\tx' $'Renamed\tsg-task'; do
  _u4_case
  set_resp "$_SITE_RES" "$_SITE_OWN"$'\n'"$_own"
  run_cmd bash "$SHARED_SH" rollback u4 <<<yes
  _unmet '先从 mysecretary-site 移出'
done
_u4_case
set_resp "$_SITE" UPDATE_IN_PROGRESS
run_cmd bash "$SHARED_SH" rollback u4 <<<yes
_unmet 'UPDATE_IN_PROGRESS'
for _query in "$_SITE" "$_SITE_RES"; do
  _u4_case
  set_resp "$_query" boom 255
  run_cmd bash "$SHARED_SH" rollback u4 <<<yes
  _unmet 'mysecretary-site'
done
_shared_end

begin_case "rollback u4 mysecretary-site 不存在也能做"
_u4_case
set_resp "$_SITE" 'Stack with id mysecretary-site does not exist' 254
run_cmd bash "$SHARED_SH" rollback u4 <<<$'yes\nyes'
assert_exit "$RC" 0
assert_not_called 'describe-stack-resources --stack-name mysecretary-site'
_executed 2
_shared_end

begin_case "rollback u4 4 个实物各要恰好一个"
for _query in "$_REPO" "$_TGS" "$_SEC" "$_SGS"; do
  for _answer in '' None $'a\tb\tc'; do
    # 密钥按名字只会查到一个，查询里第二个字段是删除时间
    [ "$_query" != "$_SEC" ] || [ "$_answer" != $'a\tb\tc' ] || continue
    _u4_case
    set_resp "$_query" "$_answer"
    run_cmd bash "$SHARED_SH" rollback u4 <<<yes
    _unmet '恰好一个'
  done
  _u4_case
  set_resp "$_query" boom 255
  run_cmd bash "$SHARED_SH" rollback u4 <<<yes
  _unmet '查不到'
done
_u4_case
set_resp "$_SEC" "$_SECRET"$'\t2026-01-01T00:00:00+08:00'
run_cmd bash "$SHARED_SH" rollback u4 <<<yes
_unmet '排期删除'
for _answer in '' None boom; do
  _u4_case
  set_resp "$_VPC" "$_answer"
  [ "$_answer" != boom ] || set_resp "$_VPC" boom 255
  run_cmd bash "$SHARED_SH" rollback u4 <<<yes
  _unmet 'VpcId'
  assert_not_called 'describe-security-groups'
done
_shared_end

begin_case "rollback u4 重跑时栈里的实物和查到的不一样就停"
_u4_imported_case
set_resp "$_SGS" sg-new
run_cmd bash "$SHARED_SH" rollback u4 <<<yes
_unmet 'TaskSecurityGroup'
_shared_end

begin_case "rollback u4 导入后物理编号与导入前查到的不一致或缺一个"
for _after in "${_BACK/sg-task/sg-new}" "$_FINAL"; do
  _u4_case
  _stack_has "$_FINAL"
  add_resp "$_RES" "$_FINAL"
  add_resp "$_RES" "$_after"
  run_cmd bash "$SHARED_SH" rollback u4 <<<$'yes\nyes'
  assert_exit "$RC" 1
  assert_contains "$OUT" 'TaskSecurityGroup'
  _executed 1
done
_shared_end

begin_case "rollback u4 读不到栈参数就不建变更集"
_u4_case
set_resp "$_PARAM_KEYS" boom 255
run_cmd bash "$SHARED_SH" rollback u4 <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" '读不到栈参数'
assert_not_called 'create-change-set'
_shared_end

begin_case "rollback u4 导入回滚算失败"
for _status in IMPORT_ROLLBACK_IN_PROGRESS IMPORT_ROLLBACK_COMPLETE IMPORT_ROLLBACK_FAILED; do
  _u4_case
  set_resp "$_POLICY" "$_DENY"
  _states $'UPDATE_COMPLETE\tt0' "$_status"$'\tt1'
  run_cmd bash "$SHARED_SH" rollback u4 <<<$'yes\nyes'
  assert_exit "$RC" 1
  assert_contains "$OUT" "$_status"
  _executed 1
  assert_line_order "$_ALLOW" 'execute-change-set' "$_DENY"
done
_shared_end

begin_case "rollback u4 锁着时每一步放开后都收回"
_u4_case
set_resp "$_POLICY" "$_DENY"
run_cmd bash "$SHARED_SH" rollback u4 <<<$'yes\nyes'
assert_exit "$RC" 0
assert_line_order "$_ALLOW" 'execute-change-set' "$_DENY" '--change-set-type UPDATE' \
  "$_ALLOW" 'execute-change-set' "$_DENY"
_shared_end

begin_case "导回之后 apply u4 只移出栈里还有的 4 个"
_back_rows="$(for _id in Repository TaskSecurityGroup TargetGroup AppDbSecret; do _row Remove "$_id" - Retain; done)"
_shared_case
_stack_has "$_BACK"
set_resp "$_CHANGES" "$_back_rows"
run_cmd bash "$SHARED_SH" apply u4 <<<yes
_passed
_shared_case
_stack_has "$_BACK"
set_resp "$_CHANGES" "$(printf '%s\n' "$_back_rows" | sed '/TargetGroup/d')"
run_cmd bash "$SHARED_SH" apply u4 <<<yes
_refused
assert_contains "$OUT" 'Remove TargetGroup'
# 栈里还有的证书和解析记录照样要求移出
_shared_case
set_resp "$_CHANGES" "$_back_rows"
run_cmd bash "$SHARED_SH" apply u4 <<<yes
_refused
assert_contains "$OUT" 'Remove Certificate'
_shared_end

begin_case "证书和解析记录在栈外时 rollback u3 不建变更集"
_shared_case
_stack_has "$_BACK"
run_cmd bash "$SHARED_SH" rollback u3 <<<yes
_unmet '到这里为止，联系协调方'
_shared_end

begin_case "证书和解析记录在栈外时 rollback u2 不建变更集"
_shared_case
_stack_has "$_BACK"
run_cmd bash "$SHARED_SH" rollback u2 <<<yes
_unmet '到这里为止，联系协调方'
_shared_end

# 导入做完（或已经做过）之后第 2 步没成：说清停在哪、怎么接着做
_HALF='4 个资源已经导入本栈，输出还没有补回'
_half_done() {
  assert_exit "$RC" 1
  assert_contains "$OUT" "$_HALF"
  assert_contains "$OUT" '重跑 infra/shared.sh rollback u4'
  assert_output_lacks "$OUT" '什么都没改'
}

begin_case "rollback u4 第 2 步没输入 yes：说明已经导入、重跑即可"
for _answers in $'yes\nno' yes; do
  _u4_case
  run_cmd bash "$SHARED_SH" rollback u4 <<<"$_answers"
  _half_done
  _executed 1
done
_u4_imported_case
run_cmd bash "$SHARED_SH" rollback u4 <<<no
_half_done
_u4_imported_case
run_cmd bash "$SHARED_SH" rollback u4 </dev/null
_half_done
_shared_end

begin_case "rollback u4 第 2 步模板校验、建变更集、清单检查、执行失败都说明停在哪"
for _step in validate create wait rows execute rollback; do
  _u4_imported_case
  case "$_step" in
    validate) set_resp 'aws cloudformation validate-template' boom 255 ;;
    create) set_resp 'aws cloudformation create-change-set' boom 255 ;;
    wait)
      set_resp 'aws cloudformation wait change-set-create-complete' 'Waiter failed' 255
      set_resp "$_STATUS" $'FAILED\tboom'
      ;;
    rows) set_resp "$_CHANGES" "$(_row Modify HttpsListener False - Properties)" ;;
    execute) set_resp 'aws cloudformation execute-change-set' boom 255 ;;
    rollback) _states $'IMPORT_COMPLETE\tt0' $'UPDATE_ROLLBACK_COMPLETE\tt1' ;;
  esac
  run_cmd bash "$SHARED_SH" rollback u4 <<<yes
  _half_done
done
_shared_end

begin_case "rollback u4 没走到第 2 步、或输出已经补回时不说停在半路"
_u4_case
run_cmd bash "$SHARED_SH" rollback u4 <<<no
assert_output_lacks "$OUT" "$_HALF"
_u4_case
_states $'UPDATE_COMPLETE\tt0' $'IMPORT_ROLLBACK_COMPLETE\tt1'
run_cmd bash "$SHARED_SH" rollback u4 <<<yes
assert_output_lacks "$OUT" "$_HALF"
# 第 2 步执行成功、之后核对物理 ID 失败
_u4_imported_case
_states $'IMPORT_COMPLETE\tt0' $'UPDATE_COMPLETE\tt1'
add_resp "$_RES" "$_BACK"
add_resp "$_RES" "${_BACK/sg-task/sg-new}"
run_cmd bash "$SHARED_SH" rollback u4 <<<yes
assert_exit "$RC" 1
assert_output_lacks "$OUT" "$_HALF"
_shared_end

begin_case "compare u3r 比对导回后的模板"
set_resp 'aws cloudformation get-template' "$(_live_template "$INFRA_DIR/cfn/shared-u3r.yaml")"
run_cmd bash "$SHARED_SH" compare u3r
assert_exit "$RC" 0
assert_contains "$OUT" '一致：线上模板与 shared-u3r.yaml'
_shared_end

begin_case "参数不对不调用 AWS"
for _args in '' apply 'apply u0' 'apply u5' 'rollback u5' 'rollback final' 'compare u4' \
  'lock now' 'apply u2 extra' bogus; do
  # shellcheck disable=SC2086
  run_cmd bash "$SHARED_SH" $_args
  assert_exit "$RC" 1
  assert_contains "$OUT" '用法'
done
[ ! -s "$FAKE_LOG" ] || _fail "参数不对时调用了 AWS"
_shared_end

PATH="$_SAVED_PATH"
