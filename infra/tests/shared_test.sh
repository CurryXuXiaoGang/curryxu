# shellcheck shell=bash
# 由 run.sh source。

SHARED_SH="$INFRA_DIR/shared.sh"
_CHANGES='aws cloudformation describe-change-set*ResourceChange*'
_STATUS='aws cloudformation describe-change-set*StatusReason*'
# 三种 describe-stacks 各用各的键，改一个的应答不会盖掉另外两个
_STACKS='aws cloudformation describe-stacks*Stacks\[0\].StackStatus'
_PARAM_KEYS='aws cloudformation describe-stacks*Stacks\[0\].Parameters\[\].ParameterKey'
_STATE='aws cloudformation describe-stacks*LastUpdatedTime*'
_VALIDATE='aws cloudformation validate-template'
_RES='aws cloudformation describe-stack-resources'
_POLICY='aws cloudformation get-stack-policy'
_DENY='{"Statement":[{"Effect":"Deny","Action":"Update:*","Principal":"*","Resource":"*"}]}'
_ALLOW='{"Statement":[{"Effect":"Allow","Action":"Update:*","Principal":"*","Resource":"*"}]}'
_RESOURCES=$'Database\tdb-1\nHttpsListener\tlsn-1'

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

# 循环的每一轮清掉日志，免得断言被上一轮满足；清之前先查删栈
_reset_log() {
  assert_not_called 'delete-stack '
  : >"$FAKE_LOG"
}

_shared_case() {
  _reset_log
  set_resp "$_STACKS" UPDATE_COMPLETE
  set_resp "$_VALIDATE" $'BudgetEmail\tFalse\nHostedZoneId\tFalse'
  set_resp "$_PARAM_KEYS" $'BudgetEmail\tHostedZoneId'
  set_resp 'aws cloudformation create-change-set' arn:fake:changeset
  set_resp 'aws cloudformation wait change-set-create-complete' ''
  set_resp "$_CHANGES" "$(_row Modify HttpsListener False - Properties)"
  set_resp 'aws cloudformation delete-change-set' ''
  set_resp "$_RES" "$_RESOURCES"
  set_resp "$_POLICY" None
  set_resp 'aws cloudformation set-stack-policy' ''
  set_resp 'aws cloudformation execute-change-set' ''
  rm -f "$CASE_DIR/clock" "$CASE_DIR/step"
  _succeeds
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

begin_case "apply：先建变更集、列清单，输入 yes 后执行同一份"
_shared_case
run_cmd bash "$SHARED_SH" apply <<<yes
_passed
[[ $OUT == *变更清单*'Modify'$'\t''HttpsListener'*'输入 yes 执行：'* ]] || _fail "没有先列清单再问：$OUT"
assert_called 'Key=Project,Value=mysecretary'
assert_called '--change-set-type UPDATE'
assert_called "--template-body file://$INFRA_DIR/cfn/shared.yaml"
assert_called '--change-set-name shared-1'
assert_line_order 'create-change-set' 'wait change-set-create-complete' 'describe-change-set' \
  'describe-stack-resources' 'get-stack-policy' 'LastUpdatedTime' 'execute-change-set' 'sleep 5' \
  'LastUpdatedTime' 'describe-stack-resources'
assert_not_called 'set-stack-policy'
_shared_end

begin_case "线上有的参数沿用线上值（模板里有默认值也一样）"
_shared_case
set_resp "$_VALIDATE" $'BudgetEmail\tFalse\nHostedZoneId\tTrue'
run_cmd bash "$SHARED_SH" apply <<<yes
_passed
assert_called '--parameters ParameterKey=BudgetEmail,UsePreviousValue=true ParameterKey=HostedZoneId,UsePreviousValue=true'
_shared_end

begin_case "新参数有默认值就不传"
_shared_case
set_resp "$_VALIDATE" $'BudgetEmail\tFalse\nNewOne\tTrue\nHostedZoneId\tFalse\nEmptyDefault\tTrue'
run_cmd bash "$SHARED_SH" apply <<<yes
_passed
assert_called '--parameters ParameterKey=BudgetEmail,UsePreviousValue=true ParameterKey=HostedZoneId,UsePreviousValue=true'
assert_not_called 'ParameterKey=NewOne'
assert_not_called 'ParameterKey=EmptyDefault'
_shared_end

begin_case "新参数没有默认值：指出名字，不建变更集"
_shared_case
set_resp "$_VALIDATE" $'BudgetEmail\tFalse\nNewOne\tFalse\nOther\tTrue\nSecond\tFalse'
run_cmd bash "$SHARED_SH" apply <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" 'NewOne Second'
assert_output_lacks "$OUT" 'Other'
assert_not_called 'create-change-set'
assert_not_called 'execute-change-set'
assert_not_called 'set-stack-policy'
_shared_end

begin_case "读不到线上参数名或模板校验失败：不建变更集"
for _answer in boom '' None; do
  _shared_case
  set_resp "$_PARAM_KEYS" "$_answer"
  [ "$_answer" != boom ] || set_resp "$_PARAM_KEYS" boom 255
  run_cmd bash "$SHARED_SH" apply <<<yes
  assert_exit "$RC" 1
  assert_contains "$OUT" '读不到栈参数'
  assert_not_called 'create-change-set'
done
_shared_case
set_resp "$_VALIDATE" boom 255
run_cmd bash "$SHARED_SH" apply <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" '模板校验失败'
assert_not_called 'create-change-set'
_shared_end

begin_case "输入不是 yes 不执行"
for _answer in no YES '' 'yes please'; do
  _shared_case
  run_cmd bash "$SHARED_SH" apply <<<"$_answer"
  _refused
done
_reset_log
run_cmd bash "$SHARED_SH" apply </dev/null
_refused
_shared_end

begin_case "替换为 True、Conditional 或没给出时拒绝"
for _repl in True Conditional -; do
  _shared_case
  set_resp "$_CHANGES" "$(_row Modify HttpsListener "$_repl" - Properties)"
  run_cmd bash "$SHARED_SH" apply <<<yes
  _refused
  assert_contains "$OUT" '不允许的变更：Modify HttpsListener'
done
_shared_end

begin_case "只改删除策略但没给出 Replacement 也拒绝"
_shared_case
set_resp "$_CHANGES" "$(_row Modify Database - - DeletionPolicy,UpdateReplacePolicy)"
run_cmd bash "$SHARED_SH" apply <<<yes
_refused
assert_contains "$OUT" '不允许的变更：Modify Database'
_shared_end

begin_case "Import、Dynamic 等动作拒绝"
for _action in Import Dynamic SyncWithActual; do
  _shared_case
  set_resp "$_CHANGES" "$(_row "$_action" HttpsListener False)"
  run_cmd bash "$SHARED_SH" apply <<<yes
  _refused
  assert_contains "$OUT" "$_action HttpsListener"
done
_shared_end

begin_case "不保留实物的删除拒绝"
for _policy in Delete Snapshot -; do
  _shared_case
  set_resp "$_CHANGES" "$(_row Remove NeutralCertificate - "$_policy")"
  run_cmd bash "$SHARED_SH" apply <<<$'yes\nyes'
  _refused
  assert_contains "$OUT" '不允许的变更：Remove NeutralCertificate'
done
_shared_end

begin_case "清单里有一项不合格就整份拒绝"
_shared_case
set_resp "$_CHANGES" "$(_row Add Something
  _row Remove Old - Delete
  _row Modify Database False - Properties)"
run_cmd bash "$SHARED_SH" apply <<<$'yes\nyes'
_refused
assert_contains "$OUT" '不允许的变更：Remove Old'
_shared_end

begin_case "放行新增、修改和保留的删除"
_shared_case
set_resp "$_CHANGES" "$(_row Add Something
  _row Modify Database False - Properties
  _row Remove Old - Retain)"
run_cmd bash "$SHARED_SH" apply <<<$'yes\nyes'
_passed
assert_contains "$OUT" '有删除项（移出后实物保留），输入 yes 确认删除：'
assert_contains "$OUT" '输入 yes 执行：'
_shared_end

begin_case "删除项要单独确认，两问都是 yes 才执行"
for _answers in no yes $'yes\nno' $'no\nyes' $'\nyes'; do
  _shared_case
  set_resp "$_CHANGES" "$(_row Remove Old - Retain)"
  run_cmd bash "$SHARED_SH" apply <<<"$_answers"
  _refused
  assert_contains "$OUT" '输入 yes 确认删除'
done
_shared_end

begin_case "没有删除项时只问一次"
_shared_case
set_resp "$_CHANGES" "$(_row Add Something)"
run_cmd bash "$SHARED_SH" apply <<<yes
_passed
assert_output_lacks "$OUT" '确认删除'
_shared_end

begin_case "栈状态不对时停下，什么都不改"
for _status in ROLLBACK_COMPLETE UPDATE_ROLLBACK_FAILED UPDATE_IN_PROGRESS \
  UPDATE_COMPLETE_CLEANUP_IN_PROGRESS REVIEW_IN_PROGRESS; do
  _shared_case
  set_resp "$_STACKS" "$_status"
  run_cmd bash "$SHARED_SH" apply <<<yes
  assert_exit "$RC" 1
  assert_contains "$OUT" "$_status"
  assert_not_called 'create-change-set'
  assert_not_called 'execute-change-set'
  assert_not_called 'set-stack-policy'
done
_reset_log
set_resp "$_STACKS" 'Stack with id mysecretary-base does not exist' 254
run_cmd bash "$SHARED_SH" apply <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" 'NONE'
assert_not_called 'create-change-set'
assert_not_called 'execute-change-set'
assert_not_called 'set-stack-policy'
_shared_end

begin_case "可接受的栈状态"
for _status in CREATE_COMPLETE UPDATE_COMPLETE UPDATE_ROLLBACK_COMPLETE IMPORT_COMPLETE IMPORT_ROLLBACK_COMPLETE; do
  _shared_case
  set_resp "$_STACKS" "$_status"
  _succeeds
  run_cmd bash "$SHARED_SH" apply <<<yes
  _passed
done
_shared_end

begin_case "空变更集退出 0"
for _reason in "The submitted information didn't contain changes. Submit different information." \
  'No updates are to be performed.'; do
  _shared_case
  set_resp 'aws cloudformation wait change-set-create-complete' 'Waiter failed' 255
  set_resp "$_STATUS" "FAILED"$'\t'"$_reason"
  run_cmd bash "$SHARED_SH" apply <<<yes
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
run_cmd bash "$SHARED_SH" apply <<<yes
_refused
assert_contains "$OUT" 'bad value ***'
assert_output_lacks "$OUT" 'owner@example.com'
_shared_end

begin_case "空变更集且锁着：不动栈策略"
_shared_case
set_resp 'aws cloudformation wait change-set-create-complete' 'Waiter failed' 255
set_resp "$_STATUS" $'FAILED\tNo updates are to be performed.'
set_resp "$_POLICY" "$_DENY"
run_cmd bash "$SHARED_SH" apply
assert_exit "$RC" 0
assert_not_called 'set-stack-policy'
assert_not_called 'execute-change-set'
_shared_end

begin_case "建了变更集但没执行就退出：删掉"
for _step in "$_RES" "$_POLICY"; do
  _shared_case
  set_resp "$_step" 'boom' 255
  run_cmd bash "$SHARED_SH" apply <<<yes
  _refused
  assert_line_order 'create-change-set' 'delete-change-set --stack-name mysecretary-base --change-set-name shared-'
done
_shared_case
set_resp "$_CHANGES" 'boom' 255
run_cmd bash "$SHARED_SH" apply <<<yes
_refused
_shared_end

begin_case "执行过的变更集不删"
_shared_case
set_resp 'aws cloudformation execute-change-set' 'boom' 255
run_cmd bash "$SHARED_SH" apply <<<yes
assert_exit "$RC" 1
assert_not_called 'delete-change-set'
_shared_end

begin_case "资源变更清单为空时先说明再问"
for _rows in '' None; do
  _shared_case
  set_resp "$_CHANGES" "$_rows"
  run_cmd bash "$SHARED_SH" apply <<<no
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
run_cmd bash "$SHARED_SH" apply <<<yes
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
  run_cmd bash "$SHARED_SH" apply <<<yes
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
  run_cmd env PATH="$CASE_DIR/bin:$PATH" python3 -c "$_CTRL_C" "$1" bash "$SHARED_SH" apply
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
run_cmd bash "$SHARED_SH" apply <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" 'shared.sh lock'
_shared_end

begin_case "放不开栈策略就不执行，仍去收回"
_shared_case
set_resp "$_POLICY" "$_DENY"
set_resp 'aws cloudformation set-stack-policy' 'boom' 255
add_resp 'aws cloudformation set-stack-policy' ''
run_cmd bash "$SHARED_SH" apply <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" '放不开栈策略'
assert_not_called 'execute-change-set'
assert_line_order "$_ALLOW" "$_DENY"
assert_called 'delete-change-set'
_shared_end

begin_case "物理 ID 变了报错"
_shared_case
# 资源读两次：执行前是 _shared_case 给的那份，执行后是这一份
add_resp "$_RES" $'Database\tdb-2\nHttpsListener\tlsn-1'
run_cmd bash "$SHARED_SH" apply <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" 'Database'
assert_contains "$OUT" 'db-2'
assert_output_lacks "$OUT" 'lsn-1'
_shared_end

begin_case "增删的资源不算物理 ID 变化"
_shared_case
# 资源读两次：执行前是 _shared_case 给的那份，执行后是这一份
add_resp "$_RES" "$_RESOURCES"$'\nNewOne\tn-1'
run_cmd bash "$SHARED_SH" apply <<<yes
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
run_cmd bash "$SHARED_SH" apply <<<yes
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
  run_cmd bash "$SHARED_SH" apply <<<yes
  _passed
  [ "$(_count LastUpdatedTime)" -eq 4 ] || _fail "旧状态被当成了结果"
done
# 从没更新过的栈没有 LastUpdatedTime
_shared_case
_states $'CREATE_COMPLETE\tNone' $'CREATE_COMPLETE\tNone' $'UPDATE_COMPLETE\tt1'
run_cmd bash "$SHARED_SH" apply <<<yes
_passed
[ "$(_count LastUpdatedTime)" -eq 3 ] || _fail "旧状态被当成了结果"
# 见过进行中就说明开始了，不再看时间
_shared_case
_states $'UPDATE_COMPLETE\tt0' $'UPDATE_IN_PROGRESS\tt0' $'UPDATE_COMPLETE\tt0'
run_cmd bash "$SHARED_SH" apply <<<yes
_passed
_shared_end

begin_case "查状态失败不等于更新失败，继续等"
_shared_case
_states $'UPDATE_COMPLETE\tt0'
add_resp "$_STATE" 'boom' 255
add_resp "$_STATE" $'UPDATE_COMPLETE\tt1'
run_cmd bash "$SHARED_SH" apply <<<yes
_passed
assert_contains "$OUT" '查询栈状态失败'
_shared_end

begin_case "执行前读不到状态就不执行"
_shared_case
set_resp "$_STATE" 'boom' 255
run_cmd bash "$SHARED_SH" apply <<<yes
_refused
_shared_end

begin_case "回滚或失败状态立即判失败"
for _status in UPDATE_ROLLBACK_IN_PROGRESS UPDATE_ROLLBACK_COMPLETE_CLEANUP_IN_PROGRESS \
  UPDATE_ROLLBACK_COMPLETE UPDATE_ROLLBACK_FAILED UPDATE_FAILED; do
  _shared_case
  set_resp "$_POLICY" "$_DENY"
  _states $'UPDATE_COMPLETE\tt0' "$_status"$'\tt1'
  run_cmd bash "$SHARED_SH" apply <<<yes
  assert_exit "$RC" 1
  assert_contains "$OUT" "更新失败，栈状态 $_status"
  assert_contains "$OUT" 'describe-stack-events'
  assert_line_order 'execute-change-set' "$_DENY"
  [ "$(_count LastUpdatedTime)" -eq 2 ] || _fail "没有立即停下"
  assert_not_called 'cancel-update-stack'
done
_shared_end

# 超时：只收回栈策略、报告，别的什么都不做
begin_case "最多等 20 分钟，超时不取消"
_shared_case
set_resp "$_POLICY" "$_DENY"
_states $'UPDATE_COMPLETE\tt0' $'UPDATE_IN_PROGRESS\tt1'
echo 60 >"$CASE_DIR/step"
run_cmd bash "$SHARED_SH" apply <<<yes
assert_exit "$RC" 1
assert_contains "$OUT" 'UPDATE_IN_PROGRESS（已 1200 秒）'
assert_output_lacks "$OUT" '已 1260 秒'
assert_contains "$OUT" '超过 1200 秒'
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
run_cmd env -u AWS_MAX_ATTEMPTS PATH="$CASE_DIR/bin:$PATH" bash "$SHARED_SH" apply <<<yes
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
  run_cmd bash "$SHARED_SH" apply <<<yes
  _passed
  assert_contains "$OUT" '查询栈状态失败'
  [ "$(_count LastUpdatedTime)" -eq 3 ] || _fail "不完整的结果被当成了结果：$_bad"
done
# 执行前读到不完整的结果就不执行
for _bad in '' None UPDATE_COMPLETE; do
  _shared_case
  _states "$_bad"
  run_cmd bash "$SHARED_SH" apply <<<yes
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
run_cmd env PATH="$CASE_DIR/bin:$PATH" python3 -c "$_LIVE" "$CASE_DIR/release" bash "$SHARED_SH" apply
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
assert_contains "$OUT" '一致：线上模板与 shared.yaml'
assert_called 'get-template --stack-name mysecretary-base --template-stage Original'
_shared_end

begin_case "compare 描述里 ASCII 改一个字报不一致"
_live="$(_live_template "$INFRA_DIR/cfn/shared.yaml")"
_changed="${_live/HTTP_301/HTTP_302}"
[ "$_changed" != "$_live" ] || _fail "样例没有改到"
set_resp 'aws cloudformation get-template' "$_changed"
run_cmd bash "$SHARED_SH" compare
assert_exit "$RC" 1
assert_contains "$OUT" 'HTTP_302'
assert_output_lacks "$OUT" '一致：'
_shared_end

begin_case "参数不对不调用 AWS"
for _args in '' 'apply u2' 'apply final' 'rollback u1' 'compare u0' 'compare final' 'lock now' rollback bogus; do
  # shellcheck disable=SC2086
  run_cmd bash "$SHARED_SH" $_args
  assert_exit "$RC" 1
  assert_contains "$OUT" '用法'
done
[ ! -s "$FAKE_LOG" ] || _fail "参数不对时调用了 AWS"
_shared_end

PATH="$_SAVED_PATH"
