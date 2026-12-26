#!/usr/bin/env bash
# 更新共用栈 mysecretary-base：先建变更集、按阶段清单检查，输入 yes 才执行同一份。要用管理员身份。
# 用法：shared.sh apply u1|u2|u3|u4|final    按阶段更新
#       shared.sh rollback u1|u2|u3          退回一步（u4 没有脚本退回）
#       shared.sh compare [u0|u1|u2|u3|final] 比对线上模板与本地模板，默认 final
#       shared.sh lock                        挂拒绝一切更新的栈策略
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"

STACK=mysecretary-base
CFN_DIR="$(cd "$(dirname "$0")" && pwd)/cfn"
USAGE="用法：shared.sh apply u1|u2|u3|u4|final | rollback u1|u2|u3 | compare [u0|u1|u2|u3|final] | lock"
# 离开本栈的资源；u1 给它们加 Retain，u4 移出
LEAVING="Repository TaskSecurityGroup TargetGroup Certificate AppDbSecret DnsRecord"
NEUTRAL="NeutralCertificate NeutralDnsRecord"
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
    printf '[错误] 没有确认更新成功，更新可能仍在进行。先查栈状态：aws cloudformation describe-stacks --stack-name %s；原因看 describe-stack-events。上面若提示栈策略没有收回，运行 infra/shared.sh lock\n' "$STACK" >&2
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

stack_resources() {
  aws_cli cloudformation describe-stack-resources --stack-name "$STACK" \
    --query 'StackResources[].[LogicalResourceId,PhysicalResourceId]' --output text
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
    apply-u4) for id in $LEAVING; do required="$required Remove:$id"; done ;;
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

update() { # apply|rollback 阶段 模板
  local verb="$1" stage="$2" template="$3"
  local status resources keys key name rows reason before after policy answer
  local parameters=()

  status="$(stack_status "$STACK")"
  case "$status" in
    CREATE_COMPLETE | UPDATE_COMPLETE | UPDATE_ROLLBACK_COMPLETE | IMPORT_COMPLETE | IMPORT_ROLLBACK_COMPLETE) ;;
    *) die "栈 $STACK 处于 ${status}，不能更新。没有做任何改动" ;;
  esac
  if [ "$verb-$stage" = apply-final ]; then
    resources="$(stack_resources)" || die "读不到栈里的资源"
    if printf '%s\n' "$resources" | grep -q "^TargetGroup$(printf '\t')"; then
      die "栈 $STACK 里还有秘书的 TargetGroup，先做完迁移（apply u4）。没有做任何改动"
    fi
  fi

  # 只取参数名，值一律沿用，脚本不读
  keys="$(aws_cli cloudformation validate-template --template-body "file://$template" \
    --query 'Parameters[].ParameterKey' --output text)" || die "模板校验失败"
  for key in $keys; do
    [ "$key" = None ] || parameters+=("ParameterKey=$key,UsePreviousValue=true")
  done

  name="shared-$stage-$(date +%s)"
  # 建之前就记下：建的途中被中断，服务端也可能已经有了
  PENDING="$name"
  aws_cli cloudformation create-change-set --stack-name "$STACK" --change-set-name "$name" \
    --change-set-type UPDATE --tags Key=Project,Value=mysecretary \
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
    # 迁移完成后的验证：栈策略能放开也能收回
    if [ "$verb-$stage" = apply-final ]; then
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
  if ! check_changes "$verb-$stage" "$rows"; then
    die "变更清单超出 $verb $stage 允许的范围，没有执行"
  fi

  printf '输入 yes 执行：'
  answer=""
  read -r answer || true
  [ "$answer" = yes ] || die "没有输入 yes，什么都没改"

  before="$(stack_resources)" || die "读不到栈里的资源"
  policy="$(get_policy)" || die "读不到栈策略"
  case "$policy" in *'"Deny"'*) unlock ;; esac
  PENDING=""
  UPDATING=1
  aws_cli cloudformation execute-change-set --stack-name "$STACK" --change-set-name "$name" ||
    die "执行变更集的命令失败"
  aws_cli cloudformation wait stack-update-complete --stack-name "$STACK" ||
    die "没有等到更新成功"
  UPDATING=0
  after="$(stack_resources)" || die "更新完成，但读不到资源，没有核对物理 ID"
  check_physical_ids "$before" "$after" || die "更新完成，但有资源的物理 ID 变了"
  log "$verb $stage 完成"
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
    "2 rollback u1" | "2 rollback u2" | "2 rollback u3") ;;
    "1 compare " | "2 compare u0" | "2 compare u1" | "2 compare u2" | "2 compare u3" | "2 compare final") ;;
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
    "compare "*) compare "${2:-final}" ;;
    "lock ") lock ;;
  esac
}

# CLI 的报错常带调用者 ARN，SSO 的会话名往往就是邮箱：整个脚本的 stderr 都过一遍。
# 用管道而不是进程替换：脚本要等过滤器写完才退出
mask_emails() {
  # Ctrl-C 发给整个进程组：过滤器先死的话，收回栈策略时写 stderr 会收到 SIGPIPE
  trap '' INT TERM HUP
  LC_ALL=C sed -E 's/[A-Za-z0-9._%+=,-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/***/g'
}

# 内层括号不能省：bash 3.2 在管道自带的子 shell 里不执行 EXIT 陷阱
{ (main "$@") 2>&1 1>&3 | mask_emails >&2; } 3>&1
