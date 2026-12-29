#!/usr/bin/env bash
# 更新共用栈 mysecretary-base：先建变更集、检查变更清单，输入 yes 才执行同一份。要用管理员身份。
# 用法：shared.sh apply      用 cfn/shared.yaml 更新
#       shared.sh compare    比对线上模板与本地模板
#       shared.sh lock       挂拒绝一切更新的栈策略
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"

STACK=mysecretary-base
CFN_DIR="$(cd "$(dirname "$0")" && pwd)/cfn"
USAGE="用法：shared.sh apply | compare | lock"
POLL_SECONDS=5
LIMIT_SECONDS=1200
WORK=""
RELOCK=0
PENDING="" # 建了还没执行的变更集
UPDATING=0 # 已发出执行、还没等到成功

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
  [ -z "$WORK" ] || rm -rf "$WORK"
  exit "$rc"
}

# 放开之前先记下要收回：设置命令中途失败时也会收回
unlock() {
  RELOCK=1
  set_policy Allow || die "放不开栈策略"
}

# 删掉或移出（保留实物）的条目可能还列着，不算在栈里
stack_resources() {
  aws_cli cloudformation describe-stack-resources --stack-name "$STACK" \
    --query "StackResources[?ResourceStatus!='DELETE_COMPLETE' && ResourceStatus!='DELETE_SKIPPED'].[LogicalResourceId,PhysicalResourceId]" \
    --output text
}

delete_change_set() {
  aws_cli cloudformation delete-change-set --stack-name "$STACK" --change-set-name "$1" ||
    log "变更集 $1 没有删掉，手动删除"
}

has_word() { # 清单 单词
  case " $1 " in *" $2 "*) return 0 ;; esac
  return 1
}

# 参数：变更清单。只放行新增、不替换的修改、保留实物的删除；不合规则时指出是哪一项并返回非零
check_changes() {
  local bad=0 action id replacement policy scope ok
  while IFS=$'\t' read -r action id replacement policy scope; do
    [ -n "$action" ] || continue
    ok=1
    case "$action" in
      Add) ;;
      Modify) [ "$replacement" = False ] || ok=0 ;;
      Remove) [ "$policy" = Retain ] || ok=0 ;;
      *) ok=0 ;;
    esac
    if [ "$ok" -ne 1 ]; then
      printf '[错误] 不允许的变更：%s %s（Replacement=%s PolicyAction=%s Scope=%s）\n' \
        "$action" "$id" "$replacement" "$policy" "$scope" >&2
      bad=1
    fi
  done <<<"$1"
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

# 等本次更新结束：成功返回 0，回滚或失败返回 1，超时返回 2。超时不取消
wait_update() { # 限时秒 执行前的LastUpdatedTime
  local limit="$1" before="$2" start elapsed ok status updated started=0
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
          UPDATE_COMPLETE) return 0 ;;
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

confirm() { # 提示
  local answer=""
  printf '%s' "$1"
  read -r answer || true
  [ "$answer" != yes ] || return 0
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

# 建变更集、按清单检查、输入 yes 后执行同一份
apply() {
  local template="$CFN_DIR/shared.yaml" params existing key has_default name rows reason
  local before after policy updated rc missing="" parameters=()

  require_updatable

  # 只取参数名和模板里有没有默认值，不读任何值。线上有的沿用；线上没有的要靠默认值
  params="$(aws_cli cloudformation validate-template --template-body "file://$template" \
    --query 'Parameters[].[ParameterKey, contains(keys(@), `"DefaultValue"`)]' --output text)" || die "模板校验失败"
  existing="$(aws_cli cloudformation describe-stacks --stack-name "$STACK" \
    --query 'Stacks[0].Parameters[].ParameterKey' --output text)" || die "读不到栈参数"
  existing="$(printf '%s' "$existing" | tr -s '[:space:]' ' ')"
  case "$existing" in "" | None) die "读不到栈参数" ;; esac
  while IFS=$'\t' read -r key has_default; do
    case "$key" in "" | None) continue ;; esac
    if has_word "$existing" "$key"; then
      parameters+=("ParameterKey=$key,UsePreviousValue=true")
    elif [ "$has_default" != True ]; then
      missing="$missing $key"
    fi
  done <<<"$params"
  [ -z "$missing" ] || die "这些参数线上栈没有、模板里也没有默认值：${missing# }。没有建变更集"

  name="shared-$(date +%s)"
  # 建之前就记下：建的途中被中断，服务端也可能已经有了
  PENDING="$name"
  aws_cli cloudformation create-change-set --stack-name "$STACK" --change-set-name "$name" \
    --change-set-type UPDATE --tags 'Key=Project,Value=mysecretary' \
    --template-body "file://$template" \
    ${parameters[@]+--parameters "${parameters[@]}"} >/dev/null || die "建变更集失败"

  if ! aws_cli cloudformation wait change-set-create-complete --stack-name "$STACK" --change-set-name "$name"; then
    reason="$(aws_cli cloudformation describe-change-set --stack-name "$STACK" --change-set-name "$name" \
      --query '[Status,StatusReason]' --output text)" || die "读不到变更集 $name 的状态"
    case "$reason" in
      *"didn't contain changes"* | *"No updates are to be performed"*) ;;
      *) die "变更集生成失败：$reason" ;;
    esac
    echo "变更集为空，没有要改的"
    return 0
  fi

  rows="$(aws_cli cloudformation describe-change-set --stack-name "$STACK" --change-set-name "$name" \
    --query 'Changes[].ResourceChange.[Action, LogicalResourceId, Replacement || `"-"`, PolicyAction || `"-"`, join(`","`, Scope || `[]`) || `"-"`]' \
    --output text)" || die "读不到变更清单"
  [ "$rows" != None ] || rows=""
  [ -n "$rows" ] || echo "没有资源变更：线上与模板只差输出（Outputs）一类不涉及资源的内容"
  printf '变更清单（动作 逻辑ID Replacement PolicyAction Scope）：\n%s\n' "$rows"
  check_changes "$rows" || die "变更清单超出允许的范围，没有执行"

  case $'\n'"$rows" in
    *$'\n'Remove$'\t'*) confirm "有删除项（移出后实物保留），输入 yes 确认删除：" ;;
  esac
  confirm "输入 yes 执行："

  before="$(stack_resources)" || die "读不到栈里的资源"
  policy="$(get_policy)" || die "读不到栈策略"
  read_state || die "读不到栈状态"
  case "$policy" in *'"Deny"'*) unlock ;; esac
  PENDING=""
  UPDATING=1
  aws_cli cloudformation execute-change-set --stack-name "$STACK" --change-set-name "$name" ||
    die "执行变更集的命令失败"
  rc=0
  wait_update "$LIMIT_SECONDS" "$updated" || rc=$?
  case "$rc" in
    0) ;;
    2)
      printf '更新结束前建不了变更集。原因查：aws cloudformation describe-stack-events --stack-name %s --region %s\n等它结束，看事件，再决定是否重跑 infra/shared.sh apply\n' \
        "$STACK" "$AWS_REGION" >&2
      die "超过 ${LIMIT_SECONDS} 秒还没结束，不再等。超时不等于失败"
      ;;
    *) die "原因看 aws cloudformation describe-stack-events --stack-name $STACK --region $AWS_REGION" ;;
  esac
  UPDATING=0
  after="$(stack_resources)" || die "更新完成，但读不到资源，没有核对物理 ID"
  check_physical_ids "$before" "$after" || die "更新完成，但有资源的物理 ID 变了"
  log "apply 完成"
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

compare() {
  local template="$CFN_DIR/shared.yaml"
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
  case "$# ${1:-}" in
    "1 apply" | "1 compare" | "1 lock") ;;
    *) die "$USAGE" ;;
  esac
  require_cmd aws python3
  trap on_exit EXIT
  # 被中断时也要走 EXIT 陷阱收回栈策略
  trap 'exit 130' INT
  trap 'exit 143' TERM HUP

  "$1"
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
