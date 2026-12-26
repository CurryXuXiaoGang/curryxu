# shellcheck shell=bash
# 由 run.sh source。

SHARED_SH="$INFRA_DIR/shared.sh"
_CHANGES='aws cloudformation describe-change-set*ResourceChange*'
_STATUS='aws cloudformation describe-change-set*StatusReason*'
_STACKS='aws cloudformation describe-stacks'
_RES='aws cloudformation describe-stack-resources'
_POLICY='aws cloudformation get-stack-policy'
_DENY='{"Statement":[{"Effect":"Deny","Action":"Update:*","Principal":"*","Resource":"*"}]}'
_ALLOW='{"Statement":[{"Effect":"Allow","Action":"Update:*","Principal":"*","Resource":"*"}]}'
_SIX="Repository TaskSecurityGroup TargetGroup Certificate AppDbSecret DnsRecord"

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
  set_resp "$_RES" $'Database\tdb-1\nHttpsListener\tlsn-1'
  set_resp "$_POLICY" None
  set_resp 'aws cloudformation set-stack-policy' ''
  set_resp 'aws cloudformation execute-change-set' ''
  set_resp 'aws cloudformation wait stack-update-complete' ''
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
  'describe-stack-resources' 'get-stack-policy' 'execute-change-set' 'wait stack-update-complete' \
  'describe-stack-resources'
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
run_cmd bash "$SHARED_SH" apply final <<<yes
_passed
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
  set_resp "$_step" 'boom' 255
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
  'execute-change-set' 'wait stack-update-complete' "--stack-policy-body $_DENY"
_shared_end

begin_case "执行失败也收回"
for _step in 'aws cloudformation execute-change-set' 'aws cloudformation wait stack-update-complete'; do
  _shared_case
  set_resp "$_POLICY" "$_DENY"
  set_resp "$_step" 'boom' 255
  run_cmd bash "$SHARED_SH" apply u2 <<<yes
  assert_exit "$RC" 1
  assert_contains "$OUT" 'describe-stack-events'
  assert_contains "$OUT" '更新可能仍在进行'
  assert_contains "$OUT" 'describe-stacks --stack-name mysecretary-base'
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
  *"wait stack-update-complete"*)
    "$TESTS_DIR/fakes/aws" "\$@"
    trap 'exit 130' INT
    : >"$CASE_DIR/waiting"
    sleep 20
    exit 0
    ;;
  *set-stack-policy*'"Deny"'*)
    if [ -f "$CASE_DIR/slow" ]; then
      : >"$CASE_DIR/relocking"
      sleep 2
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
  assert_line_order "$_ALLOW" 'wait stack-update-complete' "$_DENY"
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
add_resp "$_RES" $'Database\tdb-2\nHttpsListener\tlsn-1'
run_cmd bash "$SHARED_SH" apply u2 <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" 'Database'
assert_contains "$OUT" 'db-2'
assert_output_lacks "$OUT" 'lsn-1'
_shared_end

begin_case "增删的资源不算物理 ID 变化"
_shared_case
add_resp "$_RES" $'Database\tdb-1\nNewOne\tn-1'
run_cmd bash "$SHARED_SH" apply u2 <<<yes
assert_exit "$RC" 0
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

begin_case "参数不对不调用 AWS"
for _args in '' apply 'apply u0' 'apply u5' 'rollback u4' 'rollback final' 'compare u4' \
  'lock now' 'apply u2 extra' bogus; do
  # shellcheck disable=SC2086
  run_cmd bash "$SHARED_SH" $_args
  assert_exit "$RC" 1
  assert_contains "$OUT" '用法'
done
[ ! -s "$FAKE_LOG" ] || _fail "参数不对时调用了 AWS"
_shared_end
