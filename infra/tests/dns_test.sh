# shellcheck shell=bash
# 由 run.sh source。dns.sh。

DNS_SH="$INFRA_DIR/dns.sh"
_NEW_DOMAIN=d111.cloudfront.net
_ZONE=Z08695444PTHE3MWTCGD

_dns_param() {
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*ParameterKey=='AttachDomain'*" "$1"
}

_dns_aliases() {
  set_resp 'aws cloudfront get-distribution-config --id E111*Aliases*' "$1"
}

# 类型、查询结果：空是没有记录，- 是非别名记录，其他是别名目标
_dns_record() {
  set_resp "aws route53 list-resource-record-sets --hosted-zone-id $_ZONE*Type=='$1'*" "$2"
}

# 分发带着域名、部署完成，根域名没有记录；各用例覆盖其中一项
_dns_responses() {
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*OutputKey=='DistributionId'*" E111
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*OutputKey=='DistributionDomainName'*" \
    "$_NEW_DOMAIN"
  _dns_param true
  _dns_aliases curryxu.com
  set_resp 'aws cloudfront get-distribution --id E111' Deployed
  _dns_record A ''
  _dns_record AAAA ''
  set_resp 'aws route53 change-resource-record-sets' /change/C1
  set_resp 'aws route53 wait resource-record-sets-changed' ''
}

_dns_fixture() {
  fixture dns _dns_responses
}

# 只改一批，用 CREATE 写且只写给出的类型：已有的记录不动，写的同时被别处建出来的也不会被盖掉
_assert_created() { # 类型...
  local change type
  assert_exit "$RC" 0
  assert_line_order "change-resource-record-sets --hosted-zone-id $_ZONE" 'wait resource-record-sets-changed --id /change/C1'
  change="$(grep -F 'change-resource-record-sets' "$FAKE_LOG")"
  [ "$(grep -c -F 'change-resource-record-sets' "$FAKE_LOG")" -eq 1 ] || _fail "应当只改一批"
  [ "$(printf '%s' "$change" | grep -o '"Action":"CREATE"' | wc -l)" -eq $# ] || _fail "应当有 $# 条 CREATE"
  [ "$(printf '%s' "$change" | grep -o '"Action"' | wc -l)" -eq $# ] || _fail "不应有别的动作"
  for type in "$@"; do
    assert_contains "$change" "\"Type\":\"$type\""
  done
  assert_contains "$change" "\"DNSName\":\"$_NEW_DOMAIN.\""
  assert_contains "$change" 'Z2FDTNDATAQYW2'
}

begin_case "根域名记录只在安全时写入 / 重建时没有记录：point-new 一批写 A 与 AAAA"
_dns_fixture
run_cmd bash "$DNS_SH" point-new
_assert_created A AAAA
assert_contains "$OUT" '把 curryxu.com 的 A、AAAA 记录指向 d111.cloudfront.net'
end_case

begin_case "point-new：只缺 A、AAAA 已指本站时只新建 A"
_dns_fixture
_dns_record AAAA "$_NEW_DOMAIN."
run_cmd bash "$DNS_SH" point-new
_assert_created A
end_case

begin_case "point-new：只缺 AAAA、A 已指本站时只新建 AAAA"
_dns_fixture
_dns_record A "$_NEW_DOMAIN."
run_cmd bash "$DNS_SH" point-new
_assert_created AAAA
end_case

begin_case "point-new：查过之后记录被别处建出来，CREATE 被拒时失败退出"
_dns_fixture
set_resp 'aws route53 change-resource-record-sets' 'An error occurred (InvalidChangeBatch) already exists' 254
run_cmd bash "$DNS_SH" point-new
assert_exit "$RC" 1
assert_contains "$OUT" '改 DNS 记录失败'
assert_not_called 'resource-record-sets-changed'
end_case

begin_case "point-new：两条都已指本站时不写"
_dns_fixture
_dns_record A "$_NEW_DOMAIN."
_dns_record AAAA "$_NEW_DOMAIN."
run_cmd bash "$DNS_SH" point-new
assert_exit "$RC" 0
assert_contains "$OUT" '已经指向'
assert_not_called 'change-resource-record-sets'
end_case

# 另一条记录缺着也不能写：类型、查询结果
for _case in "A d999.cloudfront.net." "AAAA d999.cloudfront.net." "A alb.example.internal."; do
  begin_case "根域名记录只在安全时写入 / 记录指向别处：point-new 拒绝（${_case}）"
  _dns_fixture
  _dns_record "${_case%% *}" "${_case#* }"
  run_cmd bash "$DNS_SH" point-new
  _value="${_case#* }"
  assert_exit "$RC" 1
  assert_contains "$OUT" "${_case%% *} 记录指向 ${_value%.}"
  assert_not_called 'change-resource-record-sets'
  end_case
done

for _type in A AAAA; do
  begin_case "point-new：非别名的 $_type 记录不当成没有记录，指出它的值"
  _dns_fixture
  _dns_record "$_type" -
  set_resp "aws route53 list-resource-record-sets --hosted-zone-id $_ZONE*Type=='$_type'*ResourceRecords*" 192.0.2.7
  run_cmd bash "$DNS_SH" point-new
  assert_exit "$RC" 1
  assert_contains "$OUT" "$_type 记录是非别名记录"
  assert_contains "$OUT" '192.0.2.7'
  assert_not_called 'change-resource-record-sets'
  end_case
done

begin_case "point-new：同一类型有多条记录时拒绝"
_dns_fixture
_dns_record A "$_NEW_DOMAIN."$'\n'"$_NEW_DOMAIN."
run_cmd bash "$DNS_SH" point-new
assert_exit "$RC" 1
assert_contains "$OUT" '不是唯一一条'
assert_not_called 'change-resource-record-sets'
end_case

begin_case "point-new：别名不在分发上时不改 DNS"
_dns_fixture
_dns_aliases None
run_cmd bash "$DNS_SH" point-new
assert_exit "$RC" 1
assert_contains "$OUT" 'infra/edge.sh --attach-domain true'
assert_not_called 'change-resource-record-sets'
end_case

begin_case "point-new：分发还没部署完时不改 DNS"
_dns_fixture
set_resp 'aws cloudfront get-distribution --id E111' InProgress
run_cmd bash "$DNS_SH" point-new
assert_exit "$RC" 1
assert_contains "$OUT" 'InProgress'
assert_not_called 'change-resource-record-sets'
end_case

begin_case "point-new：栈的 AttachDomain 不是 true 时不改 DNS"
_dns_fixture
_dns_param false
run_cmd bash "$DNS_SH" point-new
assert_exit "$RC" 1
assert_contains "$OUT" 'infra/edge.sh --attach-domain true'
assert_not_called 'change-resource-record-sets'
end_case

begin_case "point-new：读不到记录时不改 DNS"
_dns_fixture
set_resp "aws route53 list-resource-record-sets --hosted-zone-id $_ZONE*Type=='AAAA'*" \
  'An error occurred (AccessDenied)' 254
run_cmd bash "$DNS_SH" point-new
assert_exit "$RC" 1
assert_contains "$OUT" '读不到 curryxu.com 的 AAAA 记录'
assert_not_called 'change-resource-record-sets'
end_case

begin_case "dns.sh 参数写错时什么都不调用（记录不收进栈，没有 import）"
run_cmd bash "$DNS_SH" import
assert_exit "$RC" 1
assert_contains "$OUT" '用法'
assert_not_called 'aws '
end_case
