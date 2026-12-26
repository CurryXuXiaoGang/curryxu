# shellcheck shell=bash
# 由 run.sh source。

MAIL_SH="$INFRA_DIR/mail.sh"
_OWNER=owner@example.com
_ADMIN=arn:aws:iam::123456789012:user/admin
_SET=curryxu-com-mail
_STACK=support-mail
_ACTIVE='aws ses describe-active-receipt-rule-set'
_ALL_ACTIONS="iam:CreateRole iam:PutRolePolicy lambda:CreateFunction ses:CreateReceiptRule ses:SetActiveReceiptRuleSet s3:CreateBucket route53:ChangeResourceRecordSets"

# 参数：拒掉的动作（可空）
_simulate() {
  local a out="" d
  for a in $_ALL_ACTIONS; do
    d=allowed
    [ "$a" != "${1:-}" ] || d=implicitDeny
    out="$out$a"$'\t'"$d"$'\n'
  done
  set_resp 'aws iam simulate-principal-policy' "$out"
}

_mail_case() {
  export CURRYXU_MAIL_CONF="$CASE_DIR/mail.env"
  printf 'FORWARD_TO=%s\n' "$_OWNER" >"$CURRYXU_MAIL_CONF"
  set_resp 'aws sts get-caller-identity' "$_ADMIN"
  _simulate
  set_resp "$_ACTIVE" None
  add_resp "$_ACTIVE" None
  add_resp "$_ACTIVE" "$_SET"
  set_resp 'aws cloudformation describe-stacks*OutputKey==*SesIdentityArn*' arn:aws:ses:ap-southeast-1:123456789012:identity/curryxu.com
  set_resp 'aws cloudformation describe-stacks*OutputKey==*AlertTopicArn*' arn:aws:sns:ap-southeast-1:123456789012:ops
  set_resp 'aws route53 list-hosted-zones-by-name' /hostedzone/ZFAKE
  set_resp "aws cloudformation describe-stacks --stack-name $_STACK" 'Stack with id support-mail does not exist' 254
  set_resp 'aws cloudformation deploy' "Successfully created/updated stack - $_STACK"
  set_resp 'aws ses set-active-receipt-rule-set' ''
}

_no_writes() {
  assert_not_called 'cloudformation deploy'
  assert_not_called 'cloudformation delete-stack'
  assert_not_called 'set-active-receipt-rule-set'
}

begin_case "收信部署：顺序、参数，输出不含邮箱"
_mail_case
set_resp 'aws cloudformation deploy' "Parameter ForwardTo=$_OWNER accepted"
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 0
assert_called "--stack-name $_STACK "
assert_line_order 'sts get-caller-identity' 'iam simulate-principal-policy' \
  'describe-active-receipt-rule-set' 'list-hosted-zones-by-name' \
  'cloudformation deploy' 'describe-active-receipt-rule-set' \
  "set-active-receipt-rule-set --rule-set-name $_SET" 'describe-active-receipt-rule-set'
assert_called "ForwardTo=$_OWNER SesIdentityArn=arn:aws:ses:ap-southeast-1:123456789012:identity/curryxu.com AlertTopicArn=arn:aws:sns:ap-southeast-1:123456789012:ops HostedZoneId=ZFAKE"
assert_contains "$OUT" 'Parameter *** accepted'
assert_output_lacks "$OUT" "$_OWNER"
assert_not_called "--template-file $INFRA_DIR/cfn/mail.yaml"
end_case

begin_case "收信部署失败：报错里的邮箱也被替换"
_mail_case
set_resp 'aws cloudformation deploy' "bad value $_OWNER" 255
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 1
assert_contains "$OUT" 'bad value ***'
for _left in "$TMPDIR"/mail-deploy.*; do
  [ ! -e "$_left" ] || _fail "部署失败时临时目录没有清掉：$_left"
done
assert_output_lacks "$OUT" "$_OWNER"
assert_not_called 'set-active-receipt-rule-set'
end_case

begin_case "收信部署：日常身份即停"
for _arn in arn:aws:iam::123456789012:user/curryxu \
  arn:aws:sts::123456789012:assumed-role/curryxu-com-ci/session; do
  _mail_case
  set_resp 'aws sts get-caller-identity' "$_arn"
  run_cmd bash "$MAIL_SH"
  assert_exit "$RC" 1
  assert_contains "$OUT" "管理员"
done
_no_writes
assert_not_called 'simulate-principal-policy'
end_case

begin_case "收信部署：权限不足即停"
_mail_case
_simulate ses:SetActiveReceiptRuleSet
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 1
assert_contains "$OUT" "ses:SetActiveReceiptRuleSet"
_no_writes
end_case

begin_case "收信部署：模拟结果缺项也算不足"
_mail_case
set_resp 'aws iam simulate-principal-policy' ''
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 1
_no_writes
end_case

begin_case "收信部署：assumed-role 按角色 ARN 模拟，报错不带会话名"
_mail_case
set_resp 'aws sts get-caller-identity' "arn:aws:sts::123456789012:assumed-role/AdminRole/$_OWNER"
set_resp 'aws iam get-role' arn:aws:iam::123456789012:role/sso/AdminRole
_simulate iam:CreateRole
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 1
assert_called 'iam get-role --role-name AdminRole '
assert_called '--policy-source-arn arn:aws:iam::123456789012:role/sso/AdminRole '
assert_output_lacks "$OUT" "$_OWNER"
_no_writes
end_case

begin_case "收信部署：root 放行，不做模拟"
_mail_case
set_resp 'aws sts get-caller-identity' arn:aws:iam::123456789012:root
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 0
assert_not_called 'simulate-principal-policy'
end_case

begin_case "收信部署：缺配置、缺键、格式不对、本域名地址即停，报错不带值"
_mail_case
export CURRYXU_MAIL_CONF="$CASE_DIR/absent.env"
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 1
assert_contains "$OUT" "absent.env"
export CURRYXU_MAIL_CONF="$CASE_DIR/mail.env"
for _line in 'OTHER=1' 'FORWARD_TO=' 'FORWARD_TO=secretvalue' 'FORWARD_TO="secretvalue@example.com"' \
  'FORWARD_TO=secretvalue@example.com,b@example.com' 'FORWARD_TO=secretvalue@CurryXu.com' 'FORWARD_TO=secretvalue@Mail.CurryXu.com' \
  $'FORWARD_TO=secretvalue@example.com\nFORWARD_TO=b@example.com' 'FORWARD_TO=$(echo secretvalue)@example.com'; do
  printf '%s\n' "$_line" >"$CURRYXU_MAIL_CONF"
  run_cmd bash "$MAIL_SH"
  assert_exit "$RC" 1
  assert_contains "$OUT" "FORWARD_TO"
  assert_output_lacks "$OUT" "secretvalue"
done
_no_writes
end_case

begin_case "收信部署：配置里有注释和 CRLF 也能读"
_mail_case
printf '# 备注\r\nFORWARD_TO=%s\r\n' "$_OWNER" >"$CURRYXU_MAIL_CONF"
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 0
assert_called "ForwardTo=$_OWNER SesIdentityArn="
end_case

begin_case "收信部署：已有别的规则集，报名字并停"
_mail_case
set_resp "$_ACTIVE" other-rules
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 1
assert_contains "$OUT" "other-rules"
_no_writes
end_case

begin_case "收信部署：查不到生效规则集即停"
_mail_case
set_resp "$_ACTIVE" 'AccessDenied' 254
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 1
_no_writes
end_case

begin_case "收信部署：部署中途别人激活了别的规则集，不覆盖"
_mail_case
set_resp "$_ACTIVE" None
add_resp "$_ACTIVE" other-rules
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 1
assert_contains "$OUT" "other-rules"
assert_called 'cloudformation deploy'
assert_not_called 'set-active-receipt-rule-set'
end_case

begin_case "收信部署：激活后复核不符即失败"
_mail_case
set_resp "$_ACTIVE" None
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 1
assert_called 'set-active-receipt-rule-set'
end_case

begin_case "收信部署：启用规则集失败时提示重跑并说明来信会被退回"
_mail_case
set_resp 'aws ses set-active-receipt-rule-set' 'boom' 254
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 1
assert_contains "$OUT" '重跑 infra/mail.sh'
assert_contains "$OUT" '会被退回'
end_case

begin_case "收信部署：找不到唯一的托管区即停"
_mail_case
set_resp 'aws route53 list-hosted-zones-by-name' ''
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 1
_no_writes
end_case

begin_case "收信停用：生效的是本套才停"
_mail_case
set_resp "$_ACTIVE" "$_SET"
run_cmd bash "$MAIL_SH" off
assert_exit "$RC" 0
assert_called 'ses set-active-receipt-rule-set --cli-connect-timeout'
assert_not_called '--rule-set-name'
assert_not_called 'cloudformation'
end_case

begin_case "收信停用：生效的是别的或没有，不动"
for _name in other-rules None; do
  _mail_case
  set_resp "$_ACTIVE" "$_name"
  run_cmd bash "$MAIL_SH" off
  assert_exit "$RC" 0
done
assert_not_called 'set-active-receipt-rule-set'
end_case

begin_case "收信停用：日常身份即停"
_mail_case
set_resp 'aws sts get-caller-identity' arn:aws:iam::123456789012:user/curryxu
run_cmd bash "$MAIL_SH" off
assert_exit "$RC" 1
_no_writes
end_case

begin_case "收信部署：参数不对"
run_cmd bash "$MAIL_SH" on
assert_exit "$RC" 1
assert_contains "$OUT" "用法"
assert_not_called 'aws '
end_case

# CLI 的报错常带调用者 ARN，SSO 的会话名往往就是邮箱
_LEAK=some.one+sso@corp.example.co
_DENIED="An error occurred (AccessDenied): User: arn:aws:sts::123456789012:assumed-role/AdminRole/$_LEAK is not authorized; to $_OWNER"

# 参数：失败的调用、期望退出码、脚本参数（可空）
_leak_case() {
  begin_case "收信脚本：报错不带邮箱（$1 ${3:-}）"
  _mail_case
  set_resp 'aws sts get-caller-identity' "arn:aws:sts::123456789012:assumed-role/AdminRole/$_LEAK"
  set_resp 'aws iam get-role' arn:aws:iam::123456789012:role/AdminRole
  [ -z "${3:-}" ] || set_resp "$_ACTIVE" "$_SET"
  set_resp "$1" "$_DENIED" 254
  # shellcheck disable=SC2086  # 空参数要消失
  run_cmd bash "$MAIL_SH" ${3:-}
  assert_exit "$RC" "$2"
  assert_contains "$OUT" 'assumed-role/AdminRole/*** is not authorized; to ***'
  assert_output_lacks "$OUT" "$_LEAK"
  assert_output_lacks "$OUT" "$_OWNER"
  end_case
}

_leak_case 'aws sts get-caller-identity' 1
_leak_case 'aws iam get-role' 1
_leak_case 'aws iam simulate-principal-policy' 1
_leak_case "$_ACTIVE" 1
_leak_case 'aws cloudformation describe-stacks*OutputKey==*SesIdentityArn*' 1
_leak_case 'aws cloudformation describe-stacks*OutputKey==*AlertTopicArn*' 1
_leak_case 'aws route53 list-hosted-zones-by-name' 1
_leak_case "aws cloudformation describe-stacks --stack-name $_STACK" 1
_leak_case 'aws cloudformation deploy' 1
_leak_case 'aws ses set-active-receipt-rule-set' 1
_leak_case 'aws ses set-active-receipt-rule-set' 254 off
_leak_case "$_ACTIVE" 1 off

begin_case "收信部署：结束后不留临时目录"
_mail_case
run_cmd bash "$MAIL_SH"
assert_exit "$RC" 0
for _left in "$TMPDIR"/mail-deploy.*; do
  [ ! -e "$_left" ] || _fail "临时目录没有清掉：$_left"
done
end_case

unset CURRYXU_MAIL_CONF
