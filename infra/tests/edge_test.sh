# shellcheck shell=bash
# 由 run.sh source。

EDGE_SH_UNDER_TEST="$INFRA_DIR/edge.sh"
_ARN=arn:aws:elasticloadbalancing:ap-southeast-1:123456789012
_LISTENER="$_ARN:listener/app/mysecretary-alb/abc/def"
_CERT=arn:aws:acm:us-east-1:123456789012:certificate/11111111

_edge_output() {
  set_resp "aws cloudformation describe-stacks --stack-name $1*OutputKey==*'$2'*" "$3"
}

# 首次部署且一切正常；各用例覆盖其中一项
_edge_responses() {
  _edge_output mysecretary-base HttpsListenerArn "$_LISTENER"
  set_resp "aws elbv2 describe-listeners --listener-arns $_LISTENER*LoadBalancerArn*" \
    "$_ARN:loadbalancer/app/mysecretary-alb/abc"
  set_resp 'aws elbv2 describe-load-balancers*DNSName*' alb.example.internal
  _edge_output curryxu-com-base AuthSecretArn arn:secret:curryxu-com/auth-x
  set_resp 'aws secretsmanager list-secret-version-ids --secret-id curryxu-com/auth' version-7
  set_resp 'aws acm list-certificates --region us-east-1' "$_CERT"
  set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-edge' \
    'An error occurred (ValidationError): Stack with id curryxu-com-edge does not exist' 254
  set_resp 'aws cloudformation deploy' ''
  _edge_output curryxu-com-edge DistributionDomainName d111.cloudfront.net
}

edge_fixture() {
  fixture edge _edge_responses
}

# 线上已有栈；参数是它的 AttachDomain、分发上实际的别名（没有时 CLI 打印 None）
edge_live_fixture() {
  edge_fixture
  set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-edge*StackStatus*' UPDATE_COMPLETE
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*ParameterKey=='AttachDomain'*" "$1"
  _edge_output curryxu-com-edge DistributionDomainName d111.cloudfront.net
  _edge_output curryxu-com-edge DistributionId E111
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*ParameterKey=='ManageDnsRecords'*" false
  set_resp 'aws cloudfront get-distribution-config --id E111' "${2:-None}"
}

_assert_deploy_has() {
  local line
  line="$(grep -F 'aws cloudformation deploy' "$FAKE_LOG")"
  assert_contains "$line " " $1 "
}

begin_case "传了模板的每个参数"
edge_fixture
run_cmd bash "$EDGE_SH_UNDER_TEST"
assert_exit "$RC" 0
_deploy_line="$(grep -F 'aws cloudformation deploy' "$FAKE_LOG")"
_params="$(awk '/^Parameters:/ {f=1; next} /^[A-Za-z]/ {f=0} f && /^  [A-Za-z0-9]+:/ {sub(":", "", $1); print $1}' \
  "$INFRA_DIR/cfn/edge.yaml")"
[ -n "$_params" ] || _fail "没解析到模板参数"
for _p in $_params; do
  assert_contains "$_deploy_line" " $_p="
done
for _p in AlbDnsName=alb.example.internal AuthSecretArn=arn:secret:curryxu-com/auth-x \
  AuthSecretVersionId=version-7 "CertificateArn=$_CERT" AttachDomain=false \
  HostedZoneId=Z08695444PTHE3MWTCGD ManageDnsRecords=false; do
  assert_contains "$_deploy_line " " $_p "
done
assert_contains "$_deploy_line" '--stack-name curryxu-com-edge '
assert_contains "$OUT" 'd111.cloudfront.net'
end_case

begin_case "--attach-domain 缺省沿用线上的 true"
edge_live_fixture true curryxu.com
run_cmd bash "$EDGE_SH_UNDER_TEST"
assert_exit "$RC" 0
_assert_deploy_has AttachDomain=true
end_case

begin_case "--attach-domain 缺省沿用线上的 false"
edge_live_fixture false
run_cmd bash "$EDGE_SH_UNDER_TEST"
assert_exit "$RC" 0
assert_line_order 'get-distribution-config --id E111' 'aws cloudformation deploy'
_assert_deploy_has AttachDomain=false
end_case

# 切换已移了别名、栈还没更新时重跑，按 false 部署会把线上域名摘掉
for _args in "" "--attach-domain false"; do
  begin_case "分发上有别名时拒绝按 false 部署（${_args:-栈里是 false}）"
  edge_live_fixture false curryxu.com
  # shellcheck disable=SC2086
  run_cmd bash "$EDGE_SH_UNDER_TEST" $_args
  assert_exit "$RC" 1
  assert_contains "$OUT" '--attach-domain true'
  assert_contains "$OUT" '移回'
  assert_not_called 'aws cloudformation deploy'
  end_case
done

begin_case "读不到分发的别名时不按 false 部署"
edge_live_fixture false
set_resp 'aws cloudfront get-distribution-config --id E111' 'An error occurred (AccessDenied)' 254
run_cmd bash "$EDGE_SH_UNDER_TEST"
assert_exit "$RC" 1
assert_contains "$OUT" '别名'
assert_not_called 'aws cloudformation deploy'
end_case

begin_case "查不到栈状态时不部署"
edge_fixture
set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-edge*StackStatus*' \
  'An error occurred (AccessDenied)' 254
run_cmd bash "$EDGE_SH_UNDER_TEST"
assert_exit "$RC" 1
assert_not_called 'aws cloudformation deploy'
end_case

begin_case "查不到线上的 AttachDomain 时不部署"
edge_live_fixture 'An error occurred (Throttling)'
set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*ParameterKey=='AttachDomain'*" \
  'An error occurred (Throttling)' 254
run_cmd bash "$EDGE_SH_UNDER_TEST"
assert_exit "$RC" 254
assert_not_called 'aws cloudformation deploy'
end_case

begin_case "--attach-domain 显式给出时覆盖线上值（回退：别名已移走）"
edge_live_fixture true
run_cmd bash "$EDGE_SH_UNDER_TEST" --attach-domain false
assert_exit "$RC" 0
_assert_deploy_has AttachDomain=false
end_case

begin_case "线上的 AttachDomain 读不出时不部署"
edge_live_fixture None
run_cmd bash "$EDGE_SH_UNDER_TEST"
assert_exit "$RC" 1
assert_not_called 'aws cloudformation deploy'
end_case

_MANAGE="aws cloudformation describe-stacks --stack-name curryxu-com-edge*ParameterKey=='ManageDnsRecords'*"

begin_case "栈已管 DNS 记录时沿用"
edge_live_fixture true curryxu.com
set_resp "$_MANAGE" true
run_cmd bash "$EDGE_SH_UNDER_TEST"
assert_exit "$RC" 0
_assert_deploy_has ManageDnsRecords=true
end_case

# 记录留在区里（Retain）、移出栈；不然再次切换时栈会去新建已有的记录，回滚时连别名一起摘掉
begin_case "按 false 部署时栈放开 DNS 记录"
edge_live_fixture true
set_resp "$_MANAGE" true
run_cmd bash "$EDGE_SH_UNDER_TEST" --attach-domain false
assert_exit "$RC" 0
_assert_deploy_has ManageDnsRecords=false
end_case

begin_case "模板加参数之前部署的栈按没管记录处理"
edge_live_fixture true curryxu.com
set_resp "$_MANAGE" None
run_cmd bash "$EDGE_SH_UNDER_TEST"
assert_exit "$RC" 0
_assert_deploy_has ManageDnsRecords=false
end_case

begin_case "读不出 ManageDnsRecords 时不部署"
edge_live_fixture true curryxu.com
set_resp "$_MANAGE" 'An error occurred (Throttling)' 254
run_cmd bash "$EDGE_SH_UNDER_TEST"
assert_exit "$RC" 1
assert_not_called 'aws cloudformation deploy'
end_case

begin_case "首次创建失败的栈先删再建"
edge_fixture
set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-edge*StackStatus*' ROLLBACK_COMPLETE
_edge_output curryxu-com-edge DistributionDomainName d111.cloudfront.net
set_resp 'aws cloudformation delete-stack --stack-name curryxu-com-edge' ''
set_resp 'aws cloudformation wait stack-delete-complete --stack-name curryxu-com-edge' ''
run_cmd bash "$EDGE_SH_UNDER_TEST"
assert_exit "$RC" 0
assert_line_order 'delete-stack --stack-name curryxu-com-edge' 'wait stack-delete-complete' \
  'aws cloudformation deploy'
_assert_deploy_has AttachDomain=false
end_case

for _certs in "" "$_CERT"$'\t'"${_CERT}2"; do
  begin_case "us-east-1 证书不是恰好一张时不部署（${_certs:+两张}）"
  edge_fixture
  set_resp 'aws acm list-certificates --region us-east-1' "$_certs"
  run_cmd bash "$EDGE_SH_UNDER_TEST"
  assert_exit "$RC" 1
  assert_contains "$OUT" '证书'
  assert_called "DomainName=='curryxu.com'"
  assert_not_called 'aws cloudformation deploy'
  end_case
done

begin_case "参数写错时什么都不调用"
run_cmd bash "$EDGE_SH_UNDER_TEST" --attach-domain yes
assert_exit "$RC" 1
assert_contains "$OUT" '用法'
assert_not_called 'aws '
end_case
