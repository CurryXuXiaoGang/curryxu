#!/usr/bin/env bash
# 演练脚本的测试：假 aws、curl、openssl，不访问真实 AWS。
# 断言框架用 infra/tests/harness.sh。用法：bash rehearsal/tests/run.sh
set -uo pipefail

TESTS_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=../../../../../infra/tests/harness.sh
. "$TESTS_DIR/../../../../../infra/tests/harness.sh"
trap 'harness_on_exit' EXIT

SH="$TESTS_DIR/../rehearse.sh"
ADMIN=arn:aws:iam::123456789012:user/admin
T=$'\t'

setup() {
  export REHEARSAL_STATE="$CASE_DIR/state" REHEARSAL_RETRY_DELAY=0 REHEARSAL_RUN_ID=0000000001 AWS_REGION=ap-southeast-1
  set_resp 'aws' ''
  set_resp 'aws sts get-caller-identity' "$ADMIN"
  set_resp 'aws route53 list-hosted-zones-by-name' "/hostedzone/ZONE1${T}curryxu.com."
}

no_writes() {
  local verb
  for verb in create- delete- update- execute- change-resource set-stack authorize- revoke-; do
    assert_not_called " $verb"
  done
}

records() {
  mkdir -p "$REHEARSAL_STATE"
  printf '%s\t%s\n' "$@" >"$REHEARSAL_STATE/records.tsv"
}

begin_case "开头检查 / 身份不是管理员就停下，什么都不做"
setup
set_resp 'aws sts get-caller-identity' arn:aws:iam::123456789012:user/curryxu
run_cmd bash "$SH" run
assert_exit "$RC" 1
assert_contains "$OUT" 要管理员
no_writes
end_case

begin_case "开头检查 / 区域不对就停下"
setup
export AWS_REGION=us-east-1
run_cmd bash "$SH" run R1
assert_exit "$RC" 1
assert_contains "$OUT" 应为
no_writes
end_case

begin_case "开头检查 / 账号里有 rehearsal- 旧东西就停下"
setup
set_resp 'aws secretsmanager list-secrets' rehearsal-old-secret
run_cmd bash "$SH" run
assert_exit "$RC" 1
assert_contains "$OUT" rehearsal-old-secret
no_writes
end_case

begin_case "开头检查 / 上一次的记录没清掉就停下"
setup
records stack arn:stack/rehearsal-x
run_cmd bash "$SH" run
assert_exit "$RC" 1
assert_contains "$OUT" cleanup
no_writes
end_case

r5_fakes() {
  set_resp 'aws cloudformation create-stack' arn:stack/rehearsal-r5/1
  set_resp 'aws cloudformation create-change-set' arn:changeset/1
  set_resp 'aws cloudformation describe-change-set' 'Remove:Record:-'
  set_resp 'aws route53 test-dns-answer' 192.0.2.1
}

begin_case "R5 / 预期与实际一致时通过，记下栈和解析记录"
setup
r5_fakes
run_cmd bash "$SH" run R5
assert_exit "$RC" 0
assert_contains "$OUT" "R5 通过"
assert_contains "$OUT" "预期：192.0.2.1"
assert_contains "$(cat "$REHEARSAL_STATE/records.tsv")" "record${T}rehearsal-r5-0000000001.curryxu.com.|A"
assert_contains "$(cat "$REHEARSAL_STATE/records.tsv")" "stack${T}arn:stack/rehearsal-r5/1"
end_case

begin_case "R5 / 实际不符时报不过，记录保留"
setup
r5_fakes
set_resp 'aws route53 test-dns-answer' 198.51.100.9
run_cmd bash "$SH" run R5
assert_exit "$RC" 1
assert_contains "$OUT" "实际：198.51.100.9"
assert_contains "$OUT" "R5 不过"
assert_contains "$(cat "$REHEARSAL_STATE/records.tsv")" arn:stack/rehearsal-r5/1
end_case

begin_case "R5 / 中途命令失败也报不过，并且能清理"
setup
r5_fakes
set_resp 'aws cloudformation create-change-set' 'boom' 254
run_cmd bash "$SH" run R5
assert_exit "$RC" 1
assert_contains "$OUT" "R5 不过"
run_cmd bash "$SH" cleanup
assert_exit "$RC" 0
assert_called 'aws cloudformation delete-stack --stack-name arn:stack/rehearsal-r5/1'
end_case

begin_case "清理 / 只删记录里的东西，做完记录改名，重跑什么都不删"
setup
records stack arn:stack/rehearsal-a sg sg-111 secret arn:secret:rehearsal-s ecr rehearsal-r1-repo-1
run_cmd bash "$SH" cleanup
assert_exit "$RC" 0
assert_called 'aws cloudformation delete-stack --stack-name arn:stack/rehearsal-a'
assert_called 'aws ec2 delete-security-group --group-id sg-111'
assert_called 'aws secretsmanager delete-secret --secret-id arn:secret:rehearsal-s'
assert_called 'aws ecr delete-repository --repository-name rehearsal-r1-repo-1'
assert_not_called 'delete-load-balancer'
assert_not_called 'change-resource-record-sets'
: >"$FAKE_LOG"
run_cmd bash "$SH" cleanup
assert_contains "$OUT" 没有本地记录
no_writes
end_case

begin_case "清理 / 有删不掉的：报错并保留记录"
setup
records sg sg-111
set_resp 'aws ec2 delete-security-group' 'DependencyViolation' 254
run_cmd bash "$SH" cleanup
assert_exit "$RC" 1
assert_contains "$(cat "$REHEARSAL_STATE/records.tsv")" sg-111
end_case

begin_case "清理 / 记录文件里混进正式记录名也不删"
setup
records record 'mysecretary.curryxu.com.|A'
run_cmd bash "$SH" cleanup
assert_exit "$RC" 1
assert_not_called 'change-resource-record-sets'
end_case

begin_case "名字限制 / 六项全跑一遍：建的栈和模板里的域名都是 rehearsal- 开头"
setup
set_resp 'aws cloudformation create-stack' arn:stack/rehearsal-x/1
set_resp 'aws cloudformation create-change-set' arn:changeset/1
set_resp 'aws ec2 describe-vpcs' vpc-1
set_resp 'aws ec2 describe-subnets' "subnet-a${T}subnet-b"
set_resp 'curl' 404
set_resp 'openssl' ''
run_cmd bash "$SH" run
assert_contains "$OUT" "===== 汇总 ====="
for id in R1 R2 R3 R4 R5 R6; do assert_contains "$OUT" "===== $id ====="; done
bad="$(grep 'cloudformation create-stack ' "$FAKE_LOG" | grep -v -- '--stack-name rehearsal-' || true)"
[ -z "$bad" ] || _fail "有不是 rehearsal- 的栈：$bad"
names="$(cat "$FAKE_FILES"/* | grep -oE '[A-Za-z0-9_.-]*curryxu\.com' || true)"
assert_contains "$names" rehearsal-r4-
bad="$(printf '%s\n' "$names" | grep -v '^rehearsal-' || true)"
[ -z "$bad" ] || _fail "模板里有正式域名：$bad"
bad="$(cat "$FAKE_FILES"/* | grep -E '^ +(Name|GroupName|RepositoryName): ' | grep -vE ': (rehearsal-|!Sub)' || true)"
[ -z "$bad" ] || _fail "模板里有不是 rehearsal- 的名字：$bad"
end_case

begin_case "R3 / 只用 example.com 的自签证书，导入的记进清单，清理时删掉"
setup
set_resp 'aws cloudformation create-stack' arn:stack/rehearsal-r3/1
set_resp 'aws cloudformation create-change-set' arn:changeset/1
set_resp 'aws ec2 describe-vpcs' vpc-1
set_resp 'aws ec2 describe-subnets' "subnet-a${T}subnet-b"
set_resp 'aws acm import-certificate' arn:acm:cert/imported-old
add_resp 'aws acm import-certificate' arn:acm:cert/imported-neutral
add_resp 'aws acm import-certificate' arn:acm:cert/imported-new
set_resp 'openssl' ''
set_resp 'curl' 404
run_cmd bash "$SH" run R3
assert_called 'subjectAltName=DNS:rehearsal-a-0000000001.example.com'
assert_not_called 'curryxu.com -days'
assert_not_called 'change-resource-record-sets'
bad="$(grep -E '^(openssl|curl) ' "$FAKE_LOG" | grep 'curryxu\.com' || true)"
[ -z "$bad" ] || _fail "R3 连了 curryxu.com：$bad"
for arn in imported-old imported-neutral imported-new; do
  assert_contains "$(cat "$REHEARSAL_STATE/records.tsv")" "cert${T}arn:acm:cert/$arn"
done
run_cmd bash "$SH" cleanup
for arn in imported-old imported-neutral imported-new; do
  assert_called "aws acm delete-certificate --certificate-arn arn:acm:cert/$arn"
done
end_case

harness_summary
