# shellcheck shell=bash
# 由 run.sh source。

BASE_SH="$INFRA_DIR/base.sh"
_ARN=arn:aws:elasticloadbalancing:ap-southeast-1:123456789012
_LISTENER="$_ARN:listener/app/mysecretary-alb/abc/def"
_RULE="$_ARN:listener-rule/app/mysecretary-alb/abc/def"
_T=$'\t'
_TG_SECRETARY="$_ARN:targetgroup/secretary-api/aaa1"
_TG_BLOG="$_ARN:targetgroup/blog-web/bbb2"
_TG_OWN="$_ARN:targetgroup/curryxu-com-auth/ccc3"
_DEFAULT="[{\"Type\":\"forward\",\"TargetGroupArn\":\"$_TG_SECRETARY\"}]"
_BLOG="100${_T}${_RULE}/blog${_T}[blog-host]${_T}[{\"Type\":\"forward\",\"TargetGroupArn\":\"$_TG_BLOG\"}]"
_R110="110${_T}${_RULE}/r110${_T}[host+secret-value-9f9f]${_T}[{\"Type\":\"forward\",\"TargetGroupArn\":\"$_TG_OWN\"}]"
_R111="111${_T}${_RULE}/r111${_T}[host]${_T}[403]"
_CERTS=$'arn:cert/secretary\tTrue\narn:cert/blog\tFalse'
_CERTS_AFTER="$_CERTS"$'\narn:cert/curryxu\tFalse'

_SEND=origin-value-aaaa1111
_OTHER=origin-value-bbbb2222

_base_secret() {
  set_resp 'aws secretsmanager get-secret-value --secret-id curryxu-com/auth --version-id version-1' \
    "{\"ORIGIN_SEND\":\"$1\",\"ORIGIN_ALT\":\"$2\",\"AUTH_CODE_HMAC_SECRET\":\"hmac-cccc3333\"}"
}

_base_output() {
  set_resp "aws cloudformation describe-stacks --stack-name mysecretary-base*OutputKey==*'$1'*" "$2"
}

# 参数：目标组、健康实例数
_base_healthy() {
  set_resp "aws elbv2 describe-target-health --target-group-arn $1" "$2"
}

_base_then_healthy() {
  add_resp "aws elbv2 describe-target-health --target-group-arn $1" "$2"
}

# 首次部署且一切正常；各用例覆盖其中一项
base_fixture() {
  fixture base _base_responses
  export BASE_HEALTH_RETRY_DELAY=0
}

_base_responses() {
  _base_secret "$_SEND" "$_SEND"
  _base_output HttpsListenerArn "$_LISTENER"
  _base_output AlbSecurityGroupId sg-alb
  _base_output DbSecurityGroupId sg-db
  _base_output DbEndpoint db.example.internal
  _base_output CurryxuDbSecretArn arn:secret:curryxu/db-x
  _base_output SesIdentityArn arn:ses:identity/curryxu.com
  _base_output AlertTopicArn arn:sns:alerts
  _base_output ClusterName mysecretary
  set_resp 'aws cloudformation describe-stacks --stack-name mysecretary-base*ParameterKey==*BudgetEmail*' owner@example.com
  set_resp 'aws secretsmanager describe-secret --secret-id curryxu-com/auth' arn:secret:curryxu-com/auth-x
  set_resp 'aws secretsmanager list-secret-version-ids --secret-id curryxu-com/auth' version-1
  set_resp "aws elbv2 describe-listeners --listener-arns $_LISTENER*LoadBalancerArn*" \
    "$_ARN:loadbalancer/app/mysecretary-alb/abc"
  set_resp 'aws elbv2 describe-load-balancers' "vpc-1${_T}subnet-a,subnet-b"
  set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-base' \
    'An error occurred (ValidationError): Stack with id curryxu-com-base does not exist' 254
  set_resp "aws elbv2 describe-listeners --listener-arns $_LISTENER*DefaultActions*" "$_DEFAULT"
  set_resp 'aws elbv2 describe-rules' "$_BLOG"
  add_resp 'aws elbv2 describe-rules' "$_BLOG"$'\n'"$_R110"$'\n'"$_R111"
  set_resp 'aws elbv2 describe-listener-certificates' "$_CERTS"
  add_resp 'aws elbv2 describe-listener-certificates' "$_CERTS_AFTER"
  set_resp 'aws cloudformation deploy' ''
  set_resp 'aws cloudformation describe-stack-resources --stack-name curryxu-com-base' \
    "$_RULE/r110${_T}$_RULE/r111"
  _base_healthy "$_TG_SECRETARY" 1
  _base_healthy "$_TG_BLOG" 1
}

# 本站栈已经部署过：部署前后都有本站的规则与证书
base_rerun_fixture() {
  base_fixture
  set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-base' UPDATE_COMPLETE
  set_resp 'aws elbv2 describe-rules' "$_BLOG"$'\n'"$_R110"$'\n'"$_R111"
  set_resp 'aws elbv2 describe-listener-certificates' "$_CERTS_AFTER"
}

begin_case "不影响秘书与博客 / 首次部署后：只多 2 条规则 1 张证书时成功"
base_fixture
run_cmd bash "$BASE_SH"
assert_exit "$RC" 0
assert_line_order 'aws elbv2 describe-rules' 'aws cloudformation deploy --stack-name curryxu-com-base' \
  'aws elbv2 describe-rules' "describe-target-health --target-group-arn $_TG_SECRETARY"
assert_line_order "describe-target-health --target-group-arn $_TG_BLOG" 'aws cloudformation deploy' \
  "describe-target-health --target-group-arn $_TG_BLOG"
# owner 的电脑访问不了 *.curryxu.com
assert_not_called 'curl '
assert_not_called 'aws cloudformation describe-stack-resources'
assert_not_called 'delete-stack'
assert_output_lacks "$OUT" 'secret-value-9f9f'
assert_output_lacks "$OUT" 'owner@example.com'
end_case

begin_case "传了模板的每个参数"
base_fixture
run_cmd bash "$BASE_SH"
assert_exit "$RC" 0
_deploy_line="$(grep -F 'aws cloudformation deploy' "$FAKE_LOG")"
_params="$(awk '/^Parameters:/ {f=1; next} /^[A-Za-z]/ {f=0} f && /^  [A-Za-z0-9]+:/ {sub(":", "", $1); print $1}' \
  "$INFRA_DIR/cfn/base.yaml")"
[ -n "$_params" ] || _fail "没解析到模板参数"
for _p in $_params; do
  assert_contains "$_deploy_line" " $_p="
done
for _p in DomainName=curryxu.com VpcId=vpc-1 SubnetIds=subnet-a,subnet-b "ListenerArn=$_LISTENER" \
  AlbSecurityGroupId=sg-alb AlbFullName=app/mysecretary-alb/abc ClusterName=mysecretary \
  DbHost=db.example.internal DbSecurityGroupId=sg-db DbSecretArn=arn:secret:curryxu/db-x \
  AuthSecretArn=arn:secret:curryxu-com/auth-x AuthSecretVersionId=version-1 \
  SesIdentityArn=arn:ses:identity/curryxu.com AlertTopicArn=arn:sns:alerts \
  DbInstanceId=db MonthlyBudgetUsd=20 BudgetEmail=owner@example.com OriginAltDiffers=false; do
  assert_contains "$_deploy_line " " $_p "
done
assert_contains "$_deploy_line" '--template-file '
end_case

begin_case "重跑时 110、111 是本站自己的规则仍成功"
base_rerun_fixture
run_cmd bash "$BASE_SH"
assert_exit "$RC" 0
assert_called 'aws cloudformation deploy'
assert_called 'aws cloudformation describe-stack-resources'
end_case

for _prio in 110 111; do
  begin_case "不影响秘书与博客 / 优先级已被占用：${_prio}，栈不存在"
  base_fixture
  set_resp 'aws elbv2 describe-rules' "$_BLOG"$'\n'"$_prio${_T}$_RULE/other${_T}[x]${_T}[y]"
  run_cmd bash "$BASE_SH"
  assert_exit "$RC" 1
  assert_contains "$OUT" "$_prio"
  assert_not_called 'aws cloudformation deploy'
  end_case
done

begin_case "不影响秘书与博客 / 优先级已被占用：栈存在但那条规则不是它的"
base_rerun_fixture
set_resp 'aws elbv2 describe-rules' "$_BLOG"$'\n'"111${_T}$_RULE/other${_T}[x]${_T}[y]"
run_cmd bash "$BASE_SH"
assert_exit "$RC" 1
assert_not_called 'aws cloudformation deploy'
end_case

# 部署后的监听器与部署前不符的各种情况
_base_after_case() {
  begin_case "不影响秘书与博客 / 首次部署后：$1时非零"
  base_fixture
  set_resp "$2" "$3"
  add_resp "$2" "$4"
  run_cmd bash "$BASE_SH"
  assert_exit "$RC" 1
  assert_called 'aws cloudformation deploy'
  # 手删规则后重跑是空变更集、不会重建，所以首次部署只建议删整个栈
  assert_contains "$OUT" 'delete-stack --stack-name curryxu-com-base'
  assert_contains "$OUT" 'ECR'
  assert_output_lacks "$OUT" 'delete-rule'
  assert_output_lacks "$OUT" 'secret-value-9f9f'
  end_case
}

_AFTER_OK="$_BLOG"$'\n'"$_R110"$'\n'"$_R111"
_base_after_case "默认动作变了" "aws elbv2 describe-listeners --listener-arns $_LISTENER*DefaultActions*" \
  "$_DEFAULT" '[{"Type":"forward","TargetGroupArn":"other-tg"}]'
_base_after_case "博客规则变了" 'aws elbv2 describe-rules' "$_BLOG" \
  "${_BLOG/blog-web/elsewhere}"$'\n'"$_R110"$'\n'"$_R111"
_base_after_case "博客规则没了" 'aws elbv2 describe-rules' "$_BLOG" "$_R110"$'\n'"$_R111"
_base_after_case "多出第三条规则" 'aws elbv2 describe-rules' "$_BLOG" \
  "$_AFTER_OK"$'\n'"120${_T}$_RULE/other${_T}[x]${_T}[y]"
_base_after_case "本站规则只建出一条" 'aws elbv2 describe-rules' "$_BLOG" "$_BLOG"$'\n'"$_R110"
_base_after_case "原有证书换了" 'aws elbv2 describe-listener-certificates' "$_CERTS" \
  $'arn:cert/secretary\tTrue\narn:cert/curryxu\tFalse\narn:cert/x\tFalse'
_base_after_case "多出两张证书" 'aws elbv2 describe-listener-certificates' "$_CERTS" \
  "$_CERTS_AFTER"$'\narn:cert/x\tFalse'

for _tg in "$_TG_SECRETARY" "$_TG_BLOG"; do
  begin_case "不影响秘书与博客 / 首次部署后：目标组 ${_tg##*:} 没有健康实例时非零"
  base_fixture
  _base_healthy "$_tg" 1
  _base_then_healthy "$_tg" 0
  run_cmd bash "$BASE_SH"
  assert_exit "$RC" 1
  assert_called 'aws cloudformation deploy'
  _name="${_tg#*:targetgroup/}"
  assert_contains "$OUT" "${_name%/*}"
  end_case
done

begin_case "不影响秘书与博客 / 首次部署后：健康实例比部署前少时非零"
base_fixture
_base_healthy "$_TG_BLOG" 2
_base_then_healthy "$_TG_BLOG" 1
run_cmd bash "$BASE_SH"
assert_exit "$RC" 1
assert_contains "$OUT" 'blog-web'
end_case

begin_case "不影响秘书与博客 / 首次部署后：健康实例变多算成功"
base_fixture
_base_healthy "$_TG_BLOG" 1
_base_then_healthy "$_TG_BLOG" 2
run_cmd bash "$BASE_SH"
assert_exit "$RC" 0
end_case

begin_case "不影响秘书与博客：查不到目标组健康状态时不部署"
base_fixture
set_resp "aws elbv2 describe-target-health --target-group-arn $_TG_BLOG" 'An error occurred (Throttling)' 254
run_cmd bash "$BASE_SH"
assert_exit "$RC" 1
assert_contains "$OUT" 'blog-web'
assert_not_called 'aws cloudformation deploy'
end_case

begin_case "不影响秘书与博客：按权重转发的每个目标组都查，重复的只查一次"
base_fixture
_TG_GREEN="$_ARN:targetgroup/blog-green/ddd4"
_weighted="100${_T}${_RULE}/blog${_T}[h]${_T}[{\"ForwardConfig\":{\"TargetGroups\":[{\"TargetGroupArn\":\"$_TG_BLOG\"},{\"TargetGroupArn\":\"$_TG_GREEN\"}]},\"TargetGroupArn\":\"$_TG_BLOG\"}]"
set_resp 'aws elbv2 describe-rules' "$_weighted"
_base_healthy "$_TG_GREEN" 0
run_cmd bash "$BASE_SH"
assert_exit "$RC" 1
assert_contains "$OUT" 'blog-green'
[ "$(grep -c "describe-target-health --target-group-arn $_TG_BLOG" "$FAKE_LOG")" -eq 1 ] || _fail "次数不对"
assert_not_called 'aws cloudformation deploy'
end_case

begin_case "不影响秘书与博客：监听器上认不出任何别站目标组时停下"
base_fixture
set_resp "aws elbv2 describe-listeners --listener-arns $_LISTENER*DefaultActions*" '[{"Type":"fixed-response"}]'
set_resp 'aws elbv2 describe-rules' ''
run_cmd bash "$BASE_SH"
assert_exit "$RC" 1
assert_not_called 'aws cloudformation deploy'
end_case

begin_case "密钥还没生成时不部署"
base_fixture
set_resp 'aws secretsmanager describe-secret --secret-id curryxu-com/auth' 'ResourceNotFoundException' 254
run_cmd bash "$BASE_SH"
assert_exit "$RC" 1
assert_contains "$OUT" 'secrets.sh init'
assert_not_called 'aws cloudformation deploy'
end_case

begin_case "首次创建失败留下的栈先删掉再部署"
base_fixture
set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-base' ROLLBACK_COMPLETE
set_resp 'aws cloudformation delete-stack --stack-name curryxu-com-base' ''
set_resp 'aws cloudformation wait stack-delete-complete --stack-name curryxu-com-base' ''
run_cmd bash "$BASE_SH"
assert_exit "$RC" 0
assert_line_order 'delete-stack' 'wait stack-delete-complete' 'aws cloudformation deploy'
end_case

for _pair in "$_SEND false" "$_OTHER true"; do
  begin_case "更换回源密钥：ALT 是否不同=${_pair#* }，按固定版本比对且值不外泄"
  base_fixture
  _base_secret "$_SEND" "${_pair% *}"
  run_cmd bash "$BASE_SH"
  assert_exit "$RC" 0
  assert_called '--version-id version-1'
  assert_called "OriginAltDiffers=${_pair#* }"
  for _v in "$_SEND" "$_OTHER" hmac-cccc3333; do
    assert_output_lacks "$OUT" "$_v"
    assert_not_called "$_v"
  done
  [ -z "$(ls -A "$TMPDIR")" ] || _fail "留下了临时文件"
  end_case
done

for _bad in '{"ORIGIN_SEND":"origin-value-aaaa1111"}' 'not-json-origin-value-aaaa1111'; do
  begin_case "密钥内容不对时不部署也不打印：${_bad%%-*}"
  base_fixture
  set_resp 'aws secretsmanager get-secret-value' "$_bad"
  run_cmd bash "$BASE_SH"
  assert_exit "$RC" 1
  assert_contains "$OUT" 'ORIGIN_SEND'
  assert_output_lacks "$OUT" "$_SEND"
  assert_not_called 'aws cloudformation deploy'
  end_case
done

begin_case "不影响秘书与博客：重跑时监听器不符，不建议删规则或删栈"
base_rerun_fixture
add_resp 'aws elbv2 describe-rules' "${_BLOG/blog-web/elsewhere}"$'\n'"$_R110"$'\n'"$_R111"
run_cmd bash "$BASE_SH"
assert_exit "$RC" 1
assert_contains "$OUT" 'describe-rules'
assert_output_lacks "$OUT" 'delete-rule'
assert_output_lacks "$OUT" 'delete-stack'
end_case

for _case in "110 $_R111" "111 $_R110"; do
  begin_case "栈还在但优先级 ${_case%% *} 的规则没了：部署前停下并说明怎么恢复"
  base_rerun_fixture
  set_resp 'aws elbv2 describe-rules' "$_BLOG"$'\n'"${_case#* }"
  run_cmd bash "$BASE_SH"
  assert_exit "$RC" 1
  assert_contains "$OUT" "${_case%% *}"
  assert_contains "$OUT" 'delete-stack --stack-name curryxu-com-base'
  assert_not_called 'aws cloudformation deploy'
  assert_not_called 'aws cloudformation delete-stack'
  end_case
done

for _tg in "$_TG_SECRETARY" "$_TG_BLOG"; do
  begin_case "不影响秘书与博客：改动之前目标组 ${_tg##*:} 没有健康实例就停"
  base_fixture
  set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-base' ROLLBACK_COMPLETE
  _base_healthy "$_tg" 0
  run_cmd bash "$BASE_SH"
  assert_exit "$RC" 1
  _name="${_tg#*:targetgroup/}"
  assert_contains "$OUT" "${_name%/*}"
  assert_not_called 'aws cloudformation deploy'
  assert_not_called 'delete-stack'
  end_case
done

begin_case "不影响秘书与博客 / 首次部署后：短暂不健康后恢复算成功"
base_fixture
_base_healthy "$_TG_BLOG" 1
_base_then_healthy "$_TG_BLOG" 0
_base_then_healthy "$_TG_BLOG" 1
run_cmd bash "$BASE_SH"
assert_exit "$RC" 0
end_case

begin_case "不影响秘书与博客 / 首次部署后：一直不健康时重试有上限"
base_fixture
_base_healthy "$_TG_BLOG" 1
_base_then_healthy "$_TG_BLOG" 0
run_cmd bash "$BASE_SH"
assert_exit "$RC" 1
# 部署前 1 次，部署后 3 次
[ "$(grep -c "describe-target-health --target-group-arn $_TG_BLOG" "$FAKE_LOG")" -eq 4 ] || _fail "次数不对"
end_case

begin_case "部署失败时仍比对监听器：原有项没变"
base_fixture
set_resp 'aws cloudformation deploy' 'boom' 255
set_resp 'aws elbv2 describe-rules' "$_BLOG"
set_resp 'aws elbv2 describe-listener-certificates' "$_CERTS"
run_cmd bash "$BASE_SH"
assert_exit "$RC" 1
assert_line_order 'aws cloudformation deploy' 'aws elbv2 describe-rules' 'aws elbv2 describe-listener-certificates'
assert_contains "$OUT" '部署失败'
assert_contains "$OUT" '原有项未变'
end_case

begin_case "部署失败时仍比对监听器：发现原有项变了"
base_fixture
set_resp 'aws cloudformation deploy' 'boom' 255
set_resp 'aws elbv2 describe-rules' "$_BLOG"
add_resp 'aws elbv2 describe-rules' "${_BLOG/blog-web/elsewhere}"
run_cmd bash "$BASE_SH"
assert_exit "$RC" 1
assert_contains "$OUT" '部署失败'
assert_contains "$OUT" '规则变了'
end_case

for _state in ROLLBACK_FAILED DELETE_FAILED UPDATE_ROLLBACK_FAILED UPDATE_IN_PROGRESS; do
  begin_case "栈状态 $_state 时说明原因并停下"
  base_fixture
  set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-base' "$_state"
  run_cmd bash "$BASE_SH"
  assert_exit "$RC" 1
  assert_contains "$OUT" "$_state"
  assert_not_called 'aws cloudformation deploy'
  assert_not_called 'delete-stack'
  end_case
done

for _key in HttpsListenerArn AlertTopicArn ClusterName; do
  begin_case "秘书栈缺输出 $_key 时指出名字并停下"
  base_fixture
  _base_output "$_key" None
  run_cmd bash "$BASE_SH"
  assert_exit "$RC" 1
  assert_contains "$OUT" "栈 mysecretary-base 没有输出 $_key"
  assert_not_called 'aws cloudformation deploy'
  end_case
done

begin_case "部署失败时仍比对监听器：重跑时本站规则丢了也要报出来"
base_rerun_fixture
set_resp 'aws cloudformation deploy' 'boom' 255
add_resp 'aws elbv2 describe-rules' "$_BLOG"$'\n'"$_R110"
run_cmd bash "$BASE_SH"
assert_exit "$RC" 1
assert_contains "$OUT" '111'
assert_output_lacks "$OUT" '原有项未变'
assert_output_lacks "$OUT" 'delete-stack'
end_case
