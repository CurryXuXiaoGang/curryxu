#!/usr/bin/env bash
# 部署收信栈 support-mail 并启用收信规则集，可重复运行。要用管理员身份。
# 用法：mail.sh        部署
#       mail.sh off    停用收信规则集
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"

# 栈名和告警名不带 curryxu-com- 前缀：日常身份能改、能删那个前缀下的栈和告警
STACK=support-mail
RULE_SET=curryxu-com-mail
SHARED_STACK=mysecretary-base
INFRA_DIR="$(cd "$(dirname "$0")" && pwd)"
CONF="${CURRYXU_MAIL_CONF:-$HOME/.config/curryxu-com/mail.env}"
ADMIN_ACTIONS="iam:CreateRole iam:PutRolePolicy lambda:CreateFunction ses:CreateReceiptRule ses:SetActiveReceiptRuleSet s3:CreateBucket route53:ChangeResourceRecordSets"
WORK=""

# 报错不带 ARN：SSO 的会话名常常就是邮箱
require_admin() {
  local arn source role results action missing=""
  arn="$(aws_cli sts get-caller-identity --query Arn --output text)" || die "读不到当前身份"
  case "$arn" in
    *:user/curryxu | *:assumed-role/curryxu-com-*)
      die "当前是日常部署身份。收信栈要用管理员身份部署，没有做任何改动"
      ;;
    *:root) return 0 ;;
    *:assumed-role/*)
      role="${arn#*:assumed-role/}"
      source="$(aws_cli iam get-role --role-name "${role%%/*}" --query Role.Arn --output text)" ||
        die "读不到当前角色，不能确认是管理员"
      ;;
    *) source="$arn" ;;
  esac
  # shellcheck disable=SC2086  # 按空白拆成多个动作名
  results="$(aws_cli iam simulate-principal-policy --policy-source-arn "$source" \
    --action-names $ADMIN_ACTIONS \
    --query 'EvaluationResults[].[EvalActionName,EvalDecision]' --output text)" ||
    die "模拟权限失败，不能确认是管理员"
  # 只认明确的 allowed：结果里缺项也按不允许算
  for action in $ADMIN_ACTIONS; do
    printf '%s\n' "$results" | grep -qxF "${action}$(printf '\t')allowed" || missing="$missing $action"
  done
  [ -z "$missing" ] || die "当前身份不是管理员，缺少权限：${missing# }。没有做任何改动"
}

# 只解析不 source；报错不带值
read_forward_to() {
  local line value="" count=0 pattern='^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$'
  [ -f "$CONF" ] || die "没有配置文件 ${CONF}，写一行 FORWARD_TO=<收件邮箱>"
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$line" in
      FORWARD_TO=*)
        value="${line#FORWARD_TO=}"
        count=$((count + 1))
        ;;
    esac
  done <"$CONF"
  [ "$count" -eq 1 ] || die "${CONF} 里应当恰好有一行 FORWARD_TO=<收件邮箱>"
  [[ $value =~ $pattern ]] || die "${CONF} 里 FORWARD_TO 的格式不对（只写一个邮箱，不加引号和空格）"
  case "$(printf '%s' "$value" | tr '[:upper:]' '[:lower:]')" in
    *@curryxu.com | *@*.curryxu.com) die "${CONF} 里 FORWARD_TO 不能是本域名地址，会形成邮件循环" ;;
  esac
  FORWARD_TO="$value"
}

# 打印生效规则集的名字；没有时为空
active_rule_set() {
  local name
  name="$(aws_cli ses describe-active-receipt-rule-set --query Metadata.Name --output text)" ||
    die "查不到区域里生效的收信规则集"
  [ "$name" != None ] || name=""
  printf '%s\n' "$name"
}

# 一个区域只有一套生效的规则集，别人的不能顶掉
require_free_rule_set() {
  local name
  name="$(active_rule_set)"
  case "$name" in
    "" | "$RULE_SET") ;;
    *) die "区域里正在生效的是别的收信规则集 ${name}，$1" ;;
  esac
}

turn_off() {
  local name
  name="$(active_rule_set)"
  if [ "$name" != "$RULE_SET" ]; then
    log "生效的收信规则集不是 ${RULE_SET}（现在：${name:-没有}），没有做任何改动"
    return 0
  fi
  aws_cli ses set-active-receipt-rule-set
  log "已停用收信规则集 ${RULE_SET}。MX 记录还在，这期间发给客服邮箱的信会被退回"
}

deploy() {
  local ses_arn topic zone
  read_forward_to
  require_free_rule_set "没有做任何改动"
  ses_arn="$(stack_output "$SHARED_STACK" SesIdentityArn)"
  topic="$(stack_output "$SHARED_STACK" AlertTopicArn)"
  zone="$(aws_cli route53 list-hosted-zones-by-name --dns-name curryxu.com. \
    --query "HostedZones[?Name=='curryxu.com.' && !(Config.PrivateZone)].Id" --output text)" ||
    die "查不到 curryxu.com 的托管区"
  zone="${zone#/hostedzone/}"
  case "$zone" in
    "" | None | *[[:space:]]*) die "curryxu.com 的公共托管区应当恰好一个" ;;
  esac

  WORK="$(mktemp -d "${TMPDIR:-/tmp}/mail-deploy.XXXXXX")" || die "建不了临时目录"
  trap 'rm -rf "$WORK"' EXIT
  python3 -I "$INFRA_DIR/mail/render.py" "$INFRA_DIR/cfn/mail.yaml" "$INFRA_DIR/mail/index.js" \
    >"$WORK/mail.yaml" || die "生成模板失败"

  prepare_stack "$STACK"
  log "部署栈 ${STACK}"
  # 输出并进 stderr：CLI 可能回显参数值，要一起过滤
  cfn_deploy "$STACK" "$WORK/mail.yaml" \
    "ForwardTo=${FORWARD_TO}" \
    "SesIdentityArn=${ses_arn}" \
    "AlertTopicArn=${topic}" \
    "HostedZoneId=${zone}" 1>&2 || die "部署失败，原因见 describe-stack-events"

  # 部署要几分钟，期间别人可能启用了另一套
  require_free_rule_set "栈已部署，但没有启用本站的规则集"
  aws_cli ses set-active-receipt-rule-set --rule-set-name "$RULE_SET" ||
    die "启用收信规则集失败。MX 已指向 SES 而规则集没有生效，这期间的来信会被退回；处理上面的原因后重跑 infra/mail.sh"
  [ "$(active_rule_set)" = "$RULE_SET" ] || die "启用之后生效的仍不是 ${RULE_SET}，请到 SES 控制台核对"
  log "栈 ${STACK} 部署完成，收信规则集 ${RULE_SET} 已生效"
}

main() {
  case "$# ${1:-}" in
    "0 " | "1 off") ;;
    *) die "用法：mail.sh [off]" ;;
  esac
  require_cmd aws python3
  require_admin
  if [ "${1:-}" = off ]; then
    turn_off
  else
    deploy
  fi
}

# CLI 的报错常带调用者 ARN，SSO 的会话名往往就是邮箱：整个脚本的 stderr 都过一遍。
# 用管道而不是进程替换：脚本要等过滤器写完才退出
mask_emails() {
  LC_ALL=C sed -E 's/[A-Za-z0-9._%+=,-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/***/g'
}

# 内层括号不能省：bash 3.2 在管道自带的子 shell 里不执行 EXIT 陷阱
{ (main "$@") 2>&1 1>&3 | mask_emails >&2; } 3>&1
