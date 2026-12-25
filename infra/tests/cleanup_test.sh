# shellcheck shell=bash
# 由 run.sh source。

CLEANUP="$INFRA_DIR/cleanup-old.sh"
_COLD=EDBL6ZL4AAU2D
_COLD_DOMAIN=d1swogufpdr3am.cloudfront.net
_COAC=E2QFRK1Y1B6801
_CZONE=Z08695444PTHE3MWTCGD
_CBUCKET=curryxu-com-site-123456789012

_cl_old() {
  set_resp "aws cloudfront get-distribution-config --id $_COLD*$1*" "$2" "${3:-0}"
}

_cl_record() {
  set_resp "aws route53 list-resource-record-sets --hosted-zone-id $_CZONE*Type=='$1'*" "$2"
}

# 参数：ETag 是否启用 别名个数
_cl_config() {
  printf '{"ETag":"%s","DistributionConfig":{"Aliases":{"Quantity":%s},"Enabled": %s,"Logging":{"Enabled":true}}}' \
    "$1" "$3" "$2"
}

_cl_json() {
  set_resp "aws cloudfront get-distribution-config --id $_COLD --output json" "$1"
}

# 在终端里敲入确认词
_cl_delete() {
  run_cmd python3 -I "$TESTS_DIR/pty_run.py" "${1:-curryxu.com}" bash "$CLEANUP" --delete
}

# 记录和别名都已在新分发上
_cl_responses() {
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*OutputKey==*'DistributionId'*" E111
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*OutputKey==*'DistributionDomainName'*" d111.cloudfront.net
  set_resp 'aws cloudfront get-distribution-config --id E111*Aliases*' curryxu.com
  set_resp "aws route53 list-resource-record-sets --hosted-zone-id $_CZONE*AliasTarget.DNSName==*" ''
  _cl_record A d111.cloudfront.net.
  _cl_record AAAA d111.cloudfront.net.
  _cl_old Aliases None
  _cl_old 'Origins.Items\[\].DomainName' "$_CBUCKET.s3.ap-southeast-1.amazonaws.com"
  _cl_old OriginAccessControlId "$_COAC"
  _cl_json "$(_cl_config E1 true 0)"
  add_resp "aws cloudfront get-distribution-config --id $_COLD --output json" "$(_cl_config E2 false 0)"
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*ParameterKey=='AttachDomain'*" true
  set_resp 'aws cloudwatch get-metric-statistics' 42.0
  set_resp "aws s3api get-bucket-versioning --bucket $_CBUCKET" None
  set_resp 'aws cloudfront update-distribution' ''
  set_resp 'aws cloudfront wait distribution-deployed' ''
  set_resp 'aws cloudfront delete-distribution' ''
  set_resp "aws cloudfront get-origin-access-control --id $_COAC" E3
  set_resp 'aws cloudfront delete-origin-access-control' ''
  set_resp "aws s3 rm s3://$_CBUCKET --recursive" ''
  set_resp "aws s3api delete-bucket --bucket $_CBUCKET" ''
}

_cl_fixture() {
  fixture cleanup _cl_responses
  export CURRYXU_BACKUP_DIR="$CASE_DIR/backup"
}

_cl_assert_no_writes() {
  local call
  for call in update-distribution delete-distribution delete-origin-access-control 's3 rm' delete-bucket \
    change-resource-record-sets 'aws acm'; do
    assert_not_called "$call"
  done
}

begin_case "条件满足：列出旧资源与请求数，不写任何东西"
_cl_fixture
run_cmd bash "$CLEANUP"
assert_exit "$RC" 0
for _item in "$_COLD" "$_COAC" "$_CBUCKET" 42; do
  assert_contains "$OUT" "$_item"
done
assert_output_lacks "$OUT" 'certificate'
assert_output_lacks "$OUT" '_acme'
assert_called 'get-metric-statistics --region us-east-1 --namespace AWS/CloudFront --metric-name Requests'
assert_called "Name=DistributionId,Value=$_COLD Name=Region,Value=Global"
# 回退留下的 TXT _.curryxu.com 值是旧分发域名，不承载访问，不能因它一直删不了
assert_called "ResourceRecordSets[?Type!='TXT' && ("
_cl_assert_no_writes
end_case

for _type in A AAAA; do
  begin_case "DNS 还指向旧分发（${_type}）：指出记录，带 --delete 也不删"
  _cl_fixture
  _cl_record "$_type" "$_COLD_DOMAIN."
  _cl_delete
  assert_exit "$RC" 1
  assert_contains "$OUT" "curryxu.com 的 $_type 记录"
  assert_contains "$OUT" "$_COLD_DOMAIN"
  _cl_assert_no_writes
  end_case
done

begin_case "区里别的记录指向旧分发时拒绝"
_cl_fixture
set_resp "aws route53 list-resource-record-sets --hosted-zone-id $_CZONE*AliasTarget.DNSName==*" $'www.curryxu.com.\tCNAME'
_cl_delete
assert_exit "$RC" 1
assert_contains "$OUT" 'www.curryxu.com.'
_cl_assert_no_writes
end_case

begin_case "旧分发仍挂别名时拒绝"
_cl_fixture
_cl_old Aliases curryxu.com
_cl_delete
assert_exit "$RC" 1
assert_contains "$OUT" '别名'
_cl_assert_no_writes
end_case

begin_case "新分发没有别名时拒绝"
_cl_fixture
set_resp 'aws cloudfront get-distribution-config --id E111*Aliases*' None
_cl_delete
assert_exit "$RC" 1
_cl_assert_no_writes
end_case

for _fail_key in "aws route53 list-resource-record-sets --hosted-zone-id $_CZONE*Type=='A'*" \
  "aws route53 list-resource-record-sets --hosted-zone-id $_CZONE*AliasTarget.DNSName==*" \
  "aws cloudfront get-distribution-config --id $_COLD*Aliases*" \
  'aws cloudwatch get-metric-statistics' "aws s3api get-bucket-versioning --bucket $_CBUCKET"; do
  begin_case "读不到状态时拒绝（${_fail_key%%\**}）"
  _cl_fixture
  set_resp "$_fail_key" 'An error occurred (AccessDenied)' 254
  _cl_delete
  assert_exit "$RC" 1
  _cl_assert_no_writes
  end_case
done

begin_case "旧分发的桶或 OAC 与预期不符时拒绝"
_cl_fixture
_cl_old 'Origins.Items\[\].DomainName' curryxu-com-web-123456789012.s3.ap-southeast-1.amazonaws.com
_cl_delete
assert_exit "$RC" 1
_cl_assert_no_writes
_cl_old 'Origins.Items\[\].DomainName' "$_CBUCKET.s3.ap-southeast-1.amazonaws.com"
_cl_old OriginAccessControlId EOTHER
_cl_delete
assert_exit "$RC" 1
_cl_assert_no_writes
end_case

begin_case "桶开过版本控制时拒绝（本机没有删版本的权限）"
_cl_fixture
set_resp "aws s3api get-bucket-versioning --bucket $_CBUCKET" Suspended
_cl_delete
assert_exit "$RC" 1
assert_contains "$OUT" '版本'
_cl_assert_no_writes
end_case

begin_case "确认词不对时不删"
_cl_fixture
_cl_delete yes
assert_exit "$RC" 1
assert_contains "$OUT" '/download'
assert_contains "$OUT" 'GitHub Releases'
_cl_assert_no_writes
end_case

begin_case "--delete 的确认不接受管道或重定向"
_cl_fixture
run_cmd bash "$CLEANUP" --delete <<<curryxu.com
assert_exit "$RC" 1
assert_contains "$OUT" '终端'
_cl_assert_no_writes
end_case

begin_case "栈的 AttachDomain 不是 true 时拒绝"
_cl_fixture
set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*ParameterKey=='AttachDomain'*" false
_cl_delete
assert_exit "$RC" 1
assert_contains "$OUT" 'AttachDomain'
_cl_assert_no_writes
end_case

# 等人确认的时候线上可能被改过
begin_case "确认之后根记录变了时不删"
_cl_fixture
add_resp "aws route53 list-resource-record-sets --hosted-zone-id $_CZONE*Type=='A'*" "$_COLD_DOMAIN."
_cl_delete
assert_exit "$RC" 1
assert_contains "$OUT" '/download'
assert_contains "$OUT" 'curryxu.com 的 A 记录'
_cl_assert_no_writes
end_case

begin_case "确认之后别名离开新分发时不删"
_cl_fixture
add_resp 'aws cloudfront get-distribution-config --id E111*Aliases*' None
_cl_delete
assert_exit "$RC" 1
assert_contains "$OUT" '/download'
_cl_assert_no_writes
end_case

begin_case "要停用的那份配置里带别名时不停用"
_cl_fixture
_cl_json "$(_cl_config E1 true 1)"
_cl_delete
assert_exit "$RC" 1
assert_contains "$OUT" '别名'
_cl_assert_no_writes
end_case

begin_case "停用之后配置里出现别名时不删分发"
_cl_fixture
_cl_json "$(_cl_config E1 true 0)"
add_resp "aws cloudfront get-distribution-config --id $_COLD --output json" "$(_cl_config E2 false 1)"
_cl_delete
assert_exit "$RC" 1
assert_not_called 'delete-distribution'
assert_not_called 'delete-bucket'
end_case

begin_case "--delete：停用、等部署、删分发、删 OAC、清空桶、删桶"
_cl_fixture
_cl_delete
assert_exit "$RC" 0
assert_line_order "update-distribution --id $_COLD --if-match E1" "wait distribution-deployed --id $_COLD" \
  "delete-distribution --id $_COLD --if-match E2" "delete-origin-access-control --id $_COAC --if-match E3" \
  "s3 rm s3://$_CBUCKET --recursive" "delete-bucket --bucket $_CBUCKET"
_sent="$(cat "$FAKE_FILES"/*-*)"
assert_contains "$_sent" '"Enabled": false'
assert_contains "$_sent" '"Logging": {"Enabled": true}'
assert_contains "$(find "$CURRYXU_BACKUP_DIR" -type f -perm 600)" old-bucket
assert_output_lacks "$(find "$CURRYXU_BACKUP_DIR" -type f ! -perm 600)x" old-
assert_not_called 'aws acm'
assert_not_called 'change-resource-record-sets'
end_case

begin_case "分发已删、上次中断时按记下的桶名继续"
_cl_fixture
mkdir -p "$CURRYXU_BACKUP_DIR"
echo "$_CBUCKET" >"$CURRYXU_BACKUP_DIR/old-bucket"
_cl_old Aliases 'An error occurred (NoSuchDistribution) when calling the GetDistributionConfig operation' 254
set_resp "aws cloudfront get-origin-access-control --id $_COAC" 'An error occurred (NoSuchOriginAccessControl)' 254
_cl_delete
assert_exit "$RC" 0
assert_not_called 'update-distribution'
assert_not_called 'delete-distribution'
assert_not_called 'delete-origin-access-control'
assert_line_order "s3 rm s3://$_CBUCKET" "delete-bucket --bucket $_CBUCKET"
end_case

begin_case "分发已删但没记下桶名时拒绝"
_cl_fixture
_cl_old Aliases 'An error occurred (NoSuchDistribution)' 254
_cl_delete
assert_exit "$RC" 1
_cl_assert_no_writes
end_case
