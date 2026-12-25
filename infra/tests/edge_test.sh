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

# 线上已有栈；参数是它的 AttachDomain
edge_live_fixture() {
  edge_fixture
  set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-edge*StackStatus*' UPDATE_COMPLETE
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*ParameterKey=='AttachDomain'*" "$1"
  _edge_output curryxu-com-edge DistributionDomainName d111.cloudfront.net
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
  AuthSecretVersionId=version-7 "CertificateArn=$_CERT" AttachDomain=false; do
  assert_contains "$_deploy_line " " $_p "
done
assert_contains "$_deploy_line" '--stack-name curryxu-com-edge '
assert_contains "$OUT" 'd111.cloudfront.net'
end_case

begin_case "--attach-domain 缺省沿用线上的 true"
edge_live_fixture true
run_cmd bash "$EDGE_SH_UNDER_TEST"
assert_exit "$RC" 0
_assert_deploy_has AttachDomain=true
end_case

begin_case "--attach-domain 显式给出时覆盖线上值"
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
