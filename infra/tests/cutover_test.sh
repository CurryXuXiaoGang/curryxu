# shellcheck shell=bash
# 由 run.sh source。cutover.sh 与 dns.sh。

CUTOVER="$INFRA_DIR/cutover.sh"
DNS_SH="$INFRA_DIR/dns.sh"
_OLD=EDBL6ZL4AAU2D
_OLD_DOMAIN=d1swogufpdr3am.cloudfront.net
_NEW_DOMAIN=d111.cloudfront.net
_ZONE=Z08695444PTHE3MWTCGD
_UDA='aws cloudfront update-domain-association --domain curryxu.com'
_NOT_DISABLED='An error occurred (IllegalUpdate) when calling the UpdateDomainAssociation operation: The source distribution must be disabled'

_cut_output() {
  set_resp "aws cloudformation describe-stacks --stack-name $1*OutputKey==*'$2'*" "$3"
}

_cut_param() {
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*ParameterKey=='$1'*" "$2"
}

_cut_aliases() {
  set_resp "aws cloudfront get-distribution-config --id $1*Aliases*" "$2"
}

_cut_then_aliases() {
  add_resp "aws cloudfront get-distribution-config --id $1*Aliases*" "$2"
}

_cut_record() {
  set_resp "aws route53 list-resource-record-sets --hosted-zone-id $_ZONE*Type=='$1'*" "$2"
}

_cut_records() {
  _cut_record A "$1."
  _cut_record AAAA "$1."
}

# 栈已部署、别名在旧分发、根域名指旧分发
_cut_responses() {
  local arn=arn:aws:elasticloadbalancing:ap-southeast-1:123456789012
  _cut_output mysecretary-base HttpsListenerArn "$arn:listener/app/mysecretary-alb/abc/def"
  set_resp 'aws elbv2 describe-listeners' "$arn:loadbalancer/app/mysecretary-alb/abc"
  set_resp 'aws elbv2 describe-load-balancers' alb.example.internal
  _cut_output curryxu-com-base AuthSecretArn arn:secret:curryxu-com/auth-x
  set_resp 'aws secretsmanager list-secret-version-ids' version-7
  set_resp 'aws acm list-certificates' arn:aws:acm:us-east-1:123456789012:certificate/11111111
  set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-edge*StackStatus*' UPDATE_COMPLETE
  _cut_output curryxu-com-edge DistributionId E111
  _cut_output curryxu-com-edge DistributionDomainName "$_NEW_DOMAIN"
  _cut_param AttachDomain false
  _cut_param ManageDnsRecords false
  set_resp 'aws cloudformation deploy' ''
  set_resp 'aws cloudfront update-domain-association --generate-cli-skeleton' '{}'
  set_resp "$_UDA" ''
  set_resp 'aws cloudfront associate-alias' ''
  set_resp 'aws cloudfront get-distribution-config --id E111*Enabled*' True
  set_resp "aws cloudfront get-distribution-config --id $_OLD*Enabled*" True
  set_resp "aws cloudfront get-distribution-config --id $_OLD --output json" \
    '{"ETag":"E1","DistributionConfig":{"Aliases":{"Quantity":0},"Enabled":true}}'
  set_resp 'aws cloudfront get-distribution-config --id E111*query ETag*' ETNEW
  set_resp "aws cloudfront get-distribution-config --id $_OLD*query ETag*" ETOLD
  set_resp 'aws cloudfront update-distribution' ''
  set_resp 'aws cloudfront get-distribution --id E111' Deployed
  set_resp 'aws route53 change-resource-record-sets' /change/C1
  set_resp 'aws route53 wait resource-record-sets-changed' ''
  _cut_records "$_OLD_DOMAIN"
}

_cut_fixture() {
  fixture cut _cut_responses
  export CURRYXU_BACKUP_DIR="$CASE_DIR/backup"
}

# 别名在旧分发上，移动后读到它在新分发上
_cut_before_new() {
  _cut_fixture
  _cut_aliases "$_OLD" curryxu.com
  _cut_aliases E111 None
  _cut_then_aliases E111 None
  _cut_then_aliases E111 curryxu.com
}

# 切换完成之后的线上状态；回退时别名移回旧分发
_cut_before_old() {
  _cut_fixture
  _cut_param AttachDomain true
  _cut_aliases E111 curryxu.com
  _cut_then_aliases E111 None
  _cut_aliases "$_OLD" None
  _cut_then_aliases "$_OLD" curryxu.com
}

begin_case "new：存旧配置、先按原值部署、移别名、再只改 AttachDomain"
_cut_before_new
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 0
assert_line_order "get-distribution-config --id $_OLD --output json" \
  'AttachDomain=false' "$_UDA --target-resource DistributionId=E111 --if-match ETNEW" 'AttachDomain=true'
assert_not_called 'associate-alias'
assert_not_called 'change-resource-record-sets'
assert_not_called 'update-distribution'
_saved="$(cat "$CURRYXU_BACKUP_DIR"/old-distribution-*.json)"
assert_contains "$_saved" '"ETag":"E1"'
# 里面有账号号码，只给本人读
assert_contains "$(find "$CURRYXU_BACKUP_DIR" -type f -perm 600)" old-distribution-
end_case

begin_case "new：CLI 不认识 update-domain-association 时什么都不写"
_cut_before_new
set_resp 'aws cloudfront update-domain-association --generate-cli-skeleton' 'aws: error: Invalid choice' 252
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_contains "$OUT" '升级'
assert_not_called 'aws cloudformation deploy'
assert_not_called "$_UDA"
assert_not_called 'change-resource-record-sets'
end_case

begin_case "new：移别名之前的部署失败时别名不动"
_cut_before_new
set_resp 'aws cloudformation deploy' 'Failed to create/update the stack' 255
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_contains "$OUT" '别名没有动'
assert_not_called "$_UDA"
end_case

begin_case "new：没有分发挂着域名时前置部署失败，要求运行 old"
_cut_fixture
_cut_aliases "$_OLD" None
_cut_aliases E111 None
set_resp 'aws cloudformation deploy' 'Failed to create/update the stack' 255
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_contains "$OUT" '现在运行 infra/cutover.sh old'
assert_output_lacks "$OUT" '别名没有动'
end_case

begin_case "new：读不到别名时拒绝"
_cut_before_new
set_resp "aws cloudfront get-distribution-config --id $_OLD*Aliases*" 'An error occurred (AccessDenied)' 254
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_not_called 'aws cloudformation deploy'
assert_not_called "$_UDA"
end_case

begin_case "new：旧分发配置存不下来时拒绝"
_cut_before_new
set_resp "aws cloudfront get-distribution-config --id $_OLD --output json" 'An error occurred (AccessDenied)' 254
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_not_called 'aws cloudformation deploy'
assert_not_called "$_UDA"
end_case

begin_case "new：旧分发未停用被拒时先写 TXT 再 associate-alias"
_cut_before_new
_cut_then_aliases E111 None
_cut_aliases E111 None
_cut_then_aliases E111 None
_cut_then_aliases E111 None
_cut_then_aliases E111 curryxu.com
set_resp "$_UDA" "$_NOT_DISABLED" 254
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 0
assert_line_order "$_UDA" '"Name":"_.curryxu.com."' 'wait resource-record-sets-changed --id /change/C1' \
  'associate-alias --target-distribution-id E111 --alias curryxu.com' 'AttachDomain=true'
_txt="$(grep -F '_.curryxu.com.' "$FAKE_LOG")"
assert_contains "$_txt" '"Action":"UPSERT"'
assert_contains "$_txt" '"Type":"TXT"'
assert_contains "$_txt" "\\\"$_NEW_DOMAIN\\\""
end_case

begin_case "new：移别名的其他错误直接失败"
_cut_before_new
_cut_aliases E111 None
set_resp "$_UDA" 'An error occurred (PreconditionFailed) when calling the UpdateDomainAssociation operation' 254
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_contains "$OUT" 'PreconditionFailed'
assert_contains "$OUT" '--associate-alias'
assert_not_called 'associate-alias --target'
assert_not_called 'change-resource-record-sets'
assert_not_called 'AttachDomain=true'
end_case

begin_case "new：没权限时直接失败"
_cut_before_new
_cut_aliases E111 None
set_resp "$_UDA" 'An error occurred (AccessDenied) when calling the UpdateDomainAssociation operation' 254
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_contains "$OUT" '没有权限'
assert_not_called 'associate-alias --target'
assert_output_lacks "$OUT" '--associate-alias'
assert_not_called 'change-resource-record-sets'
end_case

begin_case "new：--associate-alias 直接走备用办法"
_cut_before_new
run_cmd bash "$CUTOVER" new --associate-alias
assert_exit "$RC" 0
assert_not_called "$_UDA"
assert_line_order '"Name":"_.curryxu.com."' 'associate-alias --target-distribution-id E111' 'AttachDomain=true'
end_case

begin_case "new：命令成功但读回来别名不在目标上时失败"
_cut_before_new
_cut_aliases E111 None
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_not_called 'AttachDomain=true'
end_case

begin_case "new：别名已在新分发且栈一致时什么都不改"
_cut_fixture
_cut_param AttachDomain true
_cut_aliases E111 curryxu.com
_cut_aliases "$_OLD" None
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 0
assert_contains "$OUT" '已经在新分发'
assert_not_called 'aws cloudformation deploy'
assert_not_called "$_UDA"
end_case

begin_case "new：别名已移但栈没跟上时只补部署"
_cut_fixture
_cut_aliases E111 curryxu.com
_cut_aliases "$_OLD" None
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 0
assert_called 'AttachDomain=true'
assert_not_called 'AttachDomain=false'
assert_not_called "$_UDA"
end_case

# 第一次部署成功、第二次失败；参数是失败后新分发上的别名
_cut_second_deploy_fails() {
  _cut_before_new
  add_resp 'aws cloudformation deploy' 'Failed to create/update the stack' 255
  set_resp 'aws cloudformation deploy*AttachDomain=true*' 'Failed to create/update the stack' 255
  _cut_then_aliases E111 "$1"
}

begin_case "new：第二次部署失败但别名还在新分发"
_cut_second_deploy_fails curryxu.com
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_contains "$OUT" '别名仍在新分发'
assert_contains "$OUT" 'infra/cutover.sh new'
assert_contains "$OUT" 'infra/cutover.sh old'
end_case

begin_case "new：第二次部署失败且别名被摘掉时要求马上回退"
_cut_second_deploy_fails None
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_contains "$OUT" '马上运行 infra/cutover.sh old'
end_case

begin_case "new：根记录指向认不出的地方时拒绝，什么都不写"
_cut_before_new
_cut_record AAAA other.example.com.
run_cmd bash "$CUTOVER" new --associate-alias
assert_exit "$RC" 1
assert_contains "$OUT" 'AAAA'
assert_contains "$OUT" '什么都没改'
assert_not_called 'change-resource-record-sets'
assert_not_called 'associate-alias'
assert_not_called 'aws cloudformation deploy'
end_case

begin_case "new：读不到根记录时拒绝，补栈参数的部署也不做"
_cut_fixture
_cut_aliases E111 curryxu.com
_cut_aliases "$_OLD" None
set_resp "aws route53 list-resource-record-sets --hosted-zone-id $_ZONE*Type=='A'*" 'An error occurred (AccessDenied)' 254
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_contains "$OUT" '读不到 curryxu.com 的 A 记录'
assert_not_called 'aws cloudformation deploy'
end_case

# point-new 之后、或部分失败后重跑时，记录可能已经指向新分发
begin_case "new：根记录已指新分发时照常运行且不改记录"
_cut_before_new
_cut_records "$_NEW_DOMAIN"
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 0
assert_called "$_UDA"
assert_not_called 'change-resource-record-sets'
end_case

begin_case "切换可验证可回退 / 切回：old：根域名还指旧分发时只移别名并把栈改回 false"
_cut_before_old
run_cmd bash "$CUTOVER" old
assert_exit "$RC" 0
assert_line_order "$_UDA --target-resource DistributionId=$_OLD --if-match ETOLD" 'AttachDomain=false'
assert_not_called 'change-resource-record-sets'
assert_not_called 'update-distribution'
assert_not_called 'AttachDomain=true'
end_case

begin_case "切换可验证可回退 / 切回：old：根域名已指新分发时先改回 DNS"
_cut_before_old
_cut_records "$_NEW_DOMAIN"
run_cmd bash "$CUTOVER" old
assert_exit "$RC" 0
assert_line_order 'change-resource-record-sets' 'wait resource-record-sets-changed' "$_UDA" 'AttachDomain=false'
_change="$(grep -F 'change-resource-record-sets' "$FAKE_LOG")"
assert_contains "$_change" '"Type":"A"'
assert_contains "$_change" '"Type":"AAAA"'
assert_contains "$_change" "\"DNSName\":\"$_OLD_DOMAIN.\""
assert_contains "$_change" 'Z2FDTNDATAQYW2'
assert_output_lacks "$_change" "$_NEW_DOMAIN"
assert_not_called 'update-distribution'
end_case

begin_case "old：根记录指向认不出的地方时拒绝"
_cut_before_old
_cut_record AAAA other.example.com.
run_cmd bash "$CUTOVER" old
assert_exit "$RC" 1
assert_contains "$OUT" 'AAAA'
assert_not_called 'change-resource-record-sets'
assert_not_called "$_UDA"
end_case

begin_case "old：旧分发已停用时拒绝"
_cut_before_old
set_resp "aws cloudfront get-distribution-config --id $_OLD*Enabled*" False
run_cmd bash "$CUTOVER" old
assert_exit "$RC" 1
assert_not_called "$_UDA"
assert_not_called 'change-resource-record-sets'
assert_not_called 'aws cloudformation deploy'
end_case

begin_case "old：旧分发未停用被拒时 TXT 指回旧分发域名"
_cut_before_old
_cut_aliases "$_OLD" None
_cut_then_aliases "$_OLD" None
_cut_then_aliases "$_OLD" curryxu.com
set_resp "$_UDA" "$_NOT_DISABLED" 254
run_cmd bash "$CUTOVER" old
assert_exit "$RC" 0
assert_contains "$(grep -F '_.curryxu.com.' "$FAKE_LOG")" "\\\"$_OLD_DOMAIN\\\""
assert_line_order "associate-alias --target-distribution-id $_OLD" 'AttachDomain=false'
end_case

# 第二次部署失败回滚后的状态。associate-alias 对无人持有的域名没有文档，改用给旧分发加回别名
begin_case "old：两个分发都没有别名时用 update-distribution 加回旧分发"
_cut_before_old
_cut_aliases E111 None
run_cmd bash "$CUTOVER" old
assert_exit "$RC" 0
assert_line_order "get-distribution-config --id $_OLD --output json" "update-distribution --id $_OLD --if-match E1"
assert_not_called "$_UDA"
assert_not_called 'associate-alias'
assert_not_called 'change-resource-record-sets'
_sent="$(cat "$FAKE_FILES"/*-*.json)"
assert_contains "$_sent" '"Aliases": {"Quantity": 1, "Items": ["curryxu.com"]}'
assert_contains "$_sent" '"Enabled": true'
end_case

begin_case "old：加回别名失败时不继续部署"
_cut_before_old
_cut_aliases E111 None
set_resp 'aws cloudfront update-distribution' 'An error occurred (CNAMEAlreadyExists)' 254
run_cmd bash "$CUTOVER" old
assert_exit "$RC" 1
assert_contains "$OUT" 'CNAMEAlreadyExists'
assert_not_called 'aws cloudformation deploy'
end_case

begin_case "new：两个分发都没有别名时不移动，直接按 true 部署"
_cut_fixture
_cut_aliases "$_OLD" None
_cut_aliases E111 None
_cut_then_aliases E111 None
_cut_then_aliases E111 curryxu.com
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 0
assert_line_order 'AttachDomain=false' 'AttachDomain=true'
assert_not_called "$_UDA"
assert_not_called 'associate-alias'
assert_not_called 'update-distribution'
end_case

begin_case "new：直接部署后别名仍不在新分发时失败"
_cut_fixture
_cut_aliases "$_OLD" None
_cut_aliases E111 None
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_contains "$OUT" '读不到别名'
end_case

begin_case "new：读不到目标分发的版本号时不移别名"
_cut_before_new
set_resp 'aws cloudfront get-distribution-config --id E111*query ETag*' 'An error occurred (Throttling)' 254
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 1
assert_not_called "$_UDA"
assert_not_called 'associate-alias'
end_case

begin_case "new：IllegalUpdate 也走备用办法"
_cut_before_new
_cut_aliases E111 None
_cut_then_aliases E111 None
_cut_then_aliases E111 None
_cut_then_aliases E111 curryxu.com
set_resp "$_UDA" 'An error occurred (IllegalUpdate) when calling the UpdateDomainAssociation operation: x' 254
run_cmd bash "$CUTOVER" new
assert_exit "$RC" 0
assert_called 'associate-alias --target-distribution-id E111'
end_case

# 回退时只要不是没权限，就换备用办法：站点正等着切回去
begin_case "old：移别名的其他错误也走备用办法"
_cut_before_old
_cut_aliases "$_OLD" None
_cut_then_aliases "$_OLD" None
_cut_then_aliases "$_OLD" curryxu.com
set_resp "$_UDA" 'An error occurred (PreconditionFailed) when calling the UpdateDomainAssociation operation' 254
run_cmd bash "$CUTOVER" old
assert_exit "$RC" 0
assert_called "associate-alias --target-distribution-id $_OLD"
end_case

begin_case "old：没权限时不走备用办法"
_cut_before_old
_cut_aliases "$_OLD" None
set_resp "$_UDA" 'An error occurred (AccessDenied) when calling the UpdateDomainAssociation operation' 254
run_cmd bash "$CUTOVER" old
assert_exit "$RC" 1
assert_not_called 'associate-alias --target'
assert_not_called 'change-resource-record-sets'
assert_contains "$OUT" 'infra/cutover.sh old --associate-alias'
end_case

begin_case "old：栈部署失败时说明站点已经切回"
_cut_before_old
set_resp 'aws cloudformation deploy' 'Failed to create/update the stack' 255
run_cmd bash "$CUTOVER" old
assert_exit "$RC" 1
assert_contains "$OUT" '别名已经在旧分发'
end_case

begin_case "old：别名已在旧分发且栈一致时什么都不改"
_cut_fixture
_cut_aliases E111 None
_cut_aliases "$_OLD" curryxu.com
run_cmd bash "$CUTOVER" old
assert_exit "$RC" 0
assert_contains "$OUT" '已经在旧分发'
assert_not_called "$_UDA"
assert_not_called 'change-resource-record-sets'
assert_not_called 'aws cloudformation deploy'
end_case

begin_case "cutover 参数写错时什么都不调用"
run_cmd bash "$CUTOVER" newer
assert_exit "$RC" 1
assert_contains "$OUT" '用法'
assert_not_called 'aws '
end_case

# ---------------------------------------------------------------- dns.sh

_dns_fixture() {
  _cut_fixture
  _cut_param AttachDomain true
  _cut_aliases E111 curryxu.com
}

begin_case "point-new：别名在新分发时 UPSERT A 与 AAAA"
_dns_fixture
run_cmd bash "$DNS_SH" point-new
assert_exit "$RC" 0
assert_line_order "change-resource-record-sets --hosted-zone-id $_ZONE" 'wait resource-record-sets-changed'
_change="$(grep -F 'change-resource-record-sets' "$FAKE_LOG")"
assert_contains "$_change" '"Type":"A"'
assert_contains "$_change" '"Type":"AAAA"'
assert_contains "$_change" "\"DNSName\":\"$_NEW_DOMAIN.\""
end_case

begin_case "point-new：别名不在新分发时不改 DNS"
_dns_fixture
_cut_aliases E111 None
run_cmd bash "$DNS_SH" point-new
assert_exit "$RC" 1
assert_not_called 'change-resource-record-sets'
end_case

begin_case "point-new：新分发还没部署完时不改 DNS"
_dns_fixture
set_resp 'aws cloudfront get-distribution --id E111' InProgress
run_cmd bash "$DNS_SH" point-new
assert_exit "$RC" 1
assert_contains "$OUT" 'InProgress'
assert_not_called 'change-resource-record-sets'
end_case

begin_case "point-new：栈的 AttachDomain 不是 true 时不改 DNS"
_dns_fixture
_cut_param AttachDomain false
run_cmd bash "$DNS_SH" point-new
assert_exit "$RC" 1
assert_contains "$OUT" 'AttachDomain'
assert_not_called 'change-resource-record-sets'
end_case

begin_case "point-new：读不到记录时不改 DNS"
_dns_fixture
set_resp "aws route53 list-resource-record-sets --hosted-zone-id $_ZONE*Type=='A'*" 'An error occurred (AccessDenied)' 254
run_cmd bash "$DNS_SH" point-new
assert_exit "$RC" 1
assert_not_called 'change-resource-record-sets'
end_case

_import_fixture() {
  _dns_fixture
  _cut_records "$_NEW_DOMAIN"
  set_resp 'aws cloudformation create-change-set' arn:changeset
  set_resp 'aws cloudformation wait change-set-create-complete' ''
  set_resp 'aws cloudformation describe-change-set' $'Import\tRootRecordA\nImport\tRootRecordAAAA'
  set_resp 'aws cloudformation execute-change-set' ''
  set_resp 'aws cloudformation wait stack-import-complete' ''
}

begin_case "import：两条记录已指新分发时建 IMPORT 变更集并执行"
_import_fixture
run_cmd bash "$DNS_SH" import
assert_exit "$RC" 0
# 导入标识符没有实测过，要让运行的人看到
assert_contains "$OUT" '未验证'
assert_contains "$OUT" '临时记录'
assert_output_lacks "$OUT" 'Ctrl-C'
assert_line_order 'create-change-set' 'wait change-set-create-complete' 'describe-change-set' \
  'execute-change-set' 'wait stack-import-complete'
_create="$(grep -F 'create-change-set --' "$FAKE_LOG")"
assert_contains "$_create" '--change-set-type IMPORT'
assert_contains "$_create" 'dns-import.json'
_params="$(awk '/^Parameters:/ {f=1; next} /^[A-Za-z]/ {f=0} f && /^  [A-Za-z0-9]+:/ {sub(":", "", $1); print $1}' \
  "$INFRA_DIR/cfn/edge.yaml")"
[ -n "$_params" ] || _fail "没解析到模板参数"
for _p in $_params; do
  assert_contains "$_create" "ParameterKey=$_p,"
done
assert_contains "$_create" 'ParameterKey=ManageDnsRecords,ParameterValue=true'
assert_contains "$_create" 'ParameterKey=AttachDomain,UsePreviousValue=true'
assert_not_called 'change-resource-record-sets'
end_case

begin_case "import：记录没指新分发时不建变更集"
_import_fixture
_cut_record AAAA "$_OLD_DOMAIN."
run_cmd bash "$DNS_SH" import
assert_exit "$RC" 1
assert_contains "$OUT" 'AAAA'
assert_not_called 'create-change-set'
end_case

begin_case "import：栈已管记录时什么都不做"
_import_fixture
_cut_param ManageDnsRecords true
run_cmd bash "$DNS_SH" import
assert_exit "$RC" 0
assert_not_called 'create-change-set'
end_case

begin_case "import：变更集里有导入以外的动作时删掉不执行"
_import_fixture
set_resp 'aws cloudformation describe-change-set' $'Import\tRootRecordA\nModify\tDistribution'
set_resp 'aws cloudformation delete-change-set' ''
run_cmd bash "$DNS_SH" import
assert_exit "$RC" 1
assert_called 'delete-change-set'
assert_not_called 'execute-change-set'
end_case

begin_case "import：变更集建不成时打印原因并删掉"
_import_fixture
set_resp 'aws cloudformation wait change-set-create-complete' 'Waiter ChangeSetCreateComplete failed' 255
set_resp 'aws cloudformation describe-change-set*StatusReason*' $'FAILED\tidentifier SetIdentifier is required'
set_resp 'aws cloudformation delete-change-set' ''
run_cmd bash "$DNS_SH" import
assert_exit "$RC" 1
assert_contains "$OUT" 'identifier SetIdentifier is required'
assert_called 'delete-change-set'
assert_not_called 'execute-change-set'
end_case

begin_case "导入清单的内容"
run_cmd python3 -I -c '
import json, sys
with open(sys.argv[1]) as f:
    got = {r["LogicalResourceId"]: (r["ResourceType"], r["ResourceIdentifier"]) for r in json.load(f)}
want = {
    name: ("AWS::Route53::RecordSet", {"HostedZoneId": sys.argv[2], "Name": "curryxu.com.", "Type": kind})
    for name, kind in (("RootRecordA", "A"), ("RootRecordAAAA", "AAAA"))
}
sys.exit(0 if got == want else "清单不对: %r" % got)
' "$INFRA_DIR/cfn/dns-import.json" "$_ZONE"
assert_exit "$RC" 0
end_case
