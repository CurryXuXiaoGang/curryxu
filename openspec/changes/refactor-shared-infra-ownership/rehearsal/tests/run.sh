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

# 清理删除前查名字要用到的响应
mine() {
  set_resp 'aws ec2 describe-security-groups*--group-ids' rehearsal-sg
  set_resp 'aws acm describe-certificate*Certificate.DomainName' rehearsal-a.example.com
  set_resp 'aws acm describe-certificate*ResourceRecord.Name' None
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
  set_resp 'aws cloudformation describe-change-set' 'Remove:Record:Retain'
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
mine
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
mine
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
mine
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
set_resp 'aws acm import-certificate' arn:acm:certificate/imported-old
add_resp 'aws acm import-certificate' arn:acm:certificate/imported-neutral
add_resp 'aws acm import-certificate' arn:acm:certificate/imported-new
set_resp 'openssl' ''
set_resp 'curl' 404
run_cmd bash "$SH" run R3
assert_called 'subjectAltName=DNS:rehearsal-a-0000000001.example.com'
assert_not_called 'curryxu.com -days'
assert_not_called 'change-resource-record-sets'
bad="$(grep -E '^(openssl|curl) ' "$FAKE_LOG" | grep 'curryxu\.com' || true)"
[ -z "$bad" ] || _fail "R3 连了 curryxu.com：$bad"
for arn in imported-old imported-neutral imported-new; do
  assert_contains "$(cat "$REHEARSAL_STATE/records.tsv")" "cert${T}arn:acm:certificate/$arn"
done
mine
run_cmd bash "$SH" cleanup
assert_exit "$RC" 0
for arn in imported-old imported-neutral imported-new; do
  assert_called "aws acm delete-certificate --certificate-arn arn:acm:certificate/$arn"
done
end_case

# ---------------------------------------------------------------- 清理失败不能报成功

assert_kept() { # 退出码 1、不说完成、记录原样还在
  assert_exit "$RC" 1
  assert_output_lacks "$OUT" 清理完成
  assert_contains "$(cat "$REHEARSAL_STATE/records.tsv")" "$1"
}

begin_case "清理 / 删栈失败：返回失败、记录保留"
setup
records stack arn:stack/rehearsal-a
set_resp 'aws cloudformation delete-stack' 'ExpiredToken' 254
run_cmd bash "$SH" cleanup
assert_kept arn:stack/rehearsal-a
end_case

begin_case "清理 / 等删栈结束失败：同样算没删掉"
setup
records stack arn:stack/rehearsal-a
set_resp 'aws cloudformation wait stack-delete-complete' 'Waiter StackDeleteComplete failed' 255
run_cmd bash "$SH" cleanup
assert_kept arn:stack/rehearsal-a
end_case

begin_case "清理 / 关终止保护的报错里有 does not exist，删栈失败仍算失败"
setup
records stack arn:stack/rehearsal-a
set_resp 'aws cloudformation update-termination-protection' 'does not exist' 254
set_resp 'aws cloudformation delete-stack' 'AccessDenied' 254
run_cmd bash "$SH" cleanup
assert_kept arn:stack/rehearsal-a
end_case

begin_case "清理 / 查不到栈里有什么：这个栈先不删，返回失败"
setup
records stack arn:stack/rehearsal-a
set_resp 'aws cloudformation list-stack-resources' 'Could not connect' 255
run_cmd bash "$SH" cleanup
assert_kept arn:stack/rehearsal-a
assert_not_called 'delete-stack'
end_case

begin_case "清理 / 账号里还有残留：返回失败、不归档"
setup
records stack arn:stack/rehearsal-a
set_resp 'aws secretsmanager list-secrets' rehearsal-left
run_cmd bash "$SH" cleanup
assert_kept arn:stack/rehearsal-a
assert_contains "$OUT" rehearsal-left
end_case

begin_case "清理 / 残留查不全：返回失败、不归档"
setup
records stack arn:stack/rehearsal-a
set_resp 'aws ecr describe-repositories' 'Throttling' 254
run_cmd bash "$SH" cleanup
assert_kept arn:stack/rehearsal-a
end_case

begin_case "清理 / 没有本地记录但账号里有残留：返回失败"
setup
set_resp 'aws secretsmanager list-secrets' rehearsal-left
run_cmd bash "$SH" cleanup
assert_exit "$RC" 1
assert_contains "$OUT" rehearsal-left
no_writes
end_case

# ---------------------------------------------------------------- 删除前再认一次名字

begin_case "清理 / 记录里混进别人的东西：一样都不删"
setup
records stack arn:aws:cloudformation:r:1:stack/mysecretary-base/u tg arn:x:targetgroup/mysecretary-tg/1 \
  alb arn:x:loadbalancer/app/mysecretary-alb/1 secret arn:x:secret:mysecretary/db-AbC \
  ecr mysecretary-backend sg sg-prod cert arn:x:certificate/prod sgrule 'sg-prod|sgr-1'
set_resp 'aws ec2 describe-security-groups*--group-ids' mysecretary-db
set_resp 'aws acm describe-certificate*Certificate.DomainName' curryxu.com
set_resp 'aws acm describe-certificate*ResourceRecord.Name' None
run_cmd bash "$SH" cleanup
assert_kept sg-prod
for call in delete-stack update-termination-protection delete-target-group delete-load-balancer \
  delete-secret delete-repository delete-security-group delete-certificate revoke-; do
  assert_not_called "$call"
done
end_case

begin_case "清理 / 查名字时发现安全组和证书已经没了：算删掉"
setup
records sg sg-111 cert arn:x:certificate/1
set_resp 'aws ec2 describe-security-groups*--group-ids' 'InvalidGroup.NotFound' 254
set_resp 'aws acm describe-certificate' 'ResourceNotFoundException' 254
run_cmd bash "$SH" cleanup
assert_exit "$RC" 0
end_case

# ---------------------------------------------------------------- 建之前先记名字

begin_case "意向 / 建栈回应丢了：名字已记下，清理按名字找到并删掉"
setup
r5_fakes
set_resp 'aws cloudformation create-stack' 'Read timeout' 255
run_cmd bash "$SH" run R5
assert_exit "$RC" 1
assert_contains "$(cat "$REHEARSAL_STATE/records.tsv")" "stackname${T}rehearsal-r5-0000000001"
set_resp 'aws cloudformation describe-stacks --stack-name rehearsal-r5-0000000001' arn:stack/rehearsal-r5/9
run_cmd bash "$SH" cleanup
assert_exit "$RC" 0
assert_called 'aws cloudformation delete-stack --stack-name arn:stack/rehearsal-r5/9'
end_case

begin_case "意向 / 那个名字的栈确实没建成：清理照常完成"
setup
records stackname rehearsal-r5-1
set_resp 'aws cloudformation describe-stacks --stack-name rehearsal-r5-1' 'Stack with id rehearsal-r5-1 does not exist' 254
run_cmd bash "$SH" cleanup
assert_exit "$RC" 0
assert_not_called 'delete-stack'
end_case

begin_case "意向 / 按名字查不出结果：返回失败、记录保留"
setup
records stackname rehearsal-r5-1
set_resp 'aws cloudformation describe-stacks --stack-name rehearsal-r5-1' 'Could not connect' 255
run_cmd bash "$SH" cleanup
assert_kept rehearsal-r5-1
end_case

begin_case "意向 / 导入证书回应丢了：清理按域名找到并删掉"
setup
mine
records certname rehearsal-a-1.example.com
set_resp 'aws acm list-certificates*CertificateArn' arn:x:certificate/lost
run_cmd bash "$SH" cleanup
assert_exit "$RC" 0
assert_called 'aws acm delete-certificate --certificate-arn arn:x:certificate/lost'
end_case

# ---------------------------------------------------------------- Ctrl+C

# 假 aws：遇到 wait 就一直睡，记下进程号；其余照旧
slow_wait() {
  mkdir -p "$CASE_DIR/slow"
  printf '#!/bin/bash\ncase "$*" in *" wait "*|"cloudformation wait "*) echo $$ >"%s"; exec sleep 30 ;; esac\nexec "%s" "$@"\n' \
    "$CASE_DIR/waiting" "$TESTS_DIR/fakes/aws" >"$CASE_DIR/slow/aws"
  chmod +x "$CASE_DIR/slow/aws"
}

for sig in INT HUP TERM; do
  begin_case "中断 / $sig 让正在跑的各项一起停下"
  setup
  r5_fakes
  slow_wait
  # set -m：让被测脚本单独成组，像终端里按 Ctrl+C 那样整组收到信号
  set -m
  PATH="$CASE_DIR/slow:$PATH" bash "$SH" run R5 >"$CASE_DIR/out" 2>&1 &
  runner=$!
  set +m
  for _ in $(seq 100); do
    [ -s "$CASE_DIR/waiting" ] && break
    sleep 0.1
  done
  child="$(cat "$CASE_DIR/waiting")"
  kill -"$sig" -- "-$runner"
  RC=0
  wait "$runner" || RC=$?
  sleep 0.5
  assert_exit "$RC" 130
  if kill -0 "$child" 2>/dev/null; then
    _fail "子进程 $child 还在跑"
    kill "$child"
  fi
  assert_contains "$(cat "$CASE_DIR/out")" cleanup
  end_case
done

# ---------------------------------------------------------------- 查询失败不能当成通过

r1_fakes() {
  set_resp 'aws cloudformation create-stack' arn:stack/rehearsal-r1/1
  set_resp 'aws cloudformation create-change-set' arn:changeset/1
  set_resp 'aws cloudformation describe-change-set' 'Modify:Keep:False'
  set_resp 'aws cloudformation describe-stack-resource' phys-1
  set_resp 'aws secretsmanager list-secret-version-ids' ver-1
  set_resp 'aws ec2 describe-vpcs' vpc-1
}

begin_case "断言 / 变更集读不出来：不能判“不替换任何资源”通过"
setup
r1_fakes
set_resp 'aws cloudformation describe-change-set' 'Throttling' 254
run_cmd bash "$SH" run R1
assert_exit "$RC" 1
assert_output_lacks "$OUT" "[通过] 加保留策略"
end_case

begin_case "断言 / 变更集读出来是空的：同样不算通过"
setup
r1_fakes
set_resp 'aws cloudformation describe-change-set' ''
run_cmd bash "$SH" run R1
assert_output_lacks "$OUT" "[通过] 加保留策略"
end_case

begin_case "断言 / 密钥版本查不到：None 对 None 不算通过"
setup
r1_fakes
set_resp 'aws secretsmanager list-secret-version-ids' None
run_cmd bash "$SH" run R1
assert_output_lacks "$OUT" "[通过] 密钥当前版本不变"
assert_contains "$OUT" "R1 不过"
end_case

begin_case "断言 / 物理编号查不到：前后都空不算通过"
setup
r1_fakes
set_resp 'aws cloudformation describe-stack-resource' 'Throttling' 254
run_cmd bash "$SH" run R1
assert_output_lacks "$OUT" "[通过] 导入后 4 个物理编号不变"
assert_contains "$OUT" "R1 不过"
end_case

begin_case "断言 / R4 验证记录一开始就没查到：不能判“还在”"
setup
set_resp 'aws cloudformation create-stack' arn:stack/rehearsal-r4/1
set_resp 'aws cloudformation describe-stack-resource' arn:x:certificate/1
set_resp 'aws acm describe-certificate*ResourceRecord.Name' _a.rehearsal-r4-0000000001.curryxu.com.
set_resp 'aws acm describe-certificate*Certificate.Status' ISSUED
set_resp 'aws route53 list-resource-record-sets*CNAME' None
run_cmd bash "$SH" run R4
assert_output_lacks "$OUT" "[通过] 删第一张后验证记录还在"
assert_contains "$OUT" "R4 不过"
end_case

begin_case "断言 / R6 查新资源失败：不能判“没留下”"
setup
set_resp 'aws cloudformation create-stack' arn:stack/rehearsal-r6/1
set_resp 'aws cloudformation create-change-set' arn:changeset/1
set_resp 'aws cloudformation describe-change-set' 'Add:Extra:-'
set_resp 'aws cloudformation describe-stack-resource' sg-1
set_resp 'aws ec2 describe-vpcs' vpc-1
set_resp 'aws ec2 describe-security-groups*Name=group-name,Values=rehearsal-r6-extra*' 'Throttling' 254
run_cmd bash "$SH" run R6
assert_output_lacks "$OUT" "[通过] 顺带要新建的资源没留下"
assert_contains "$OUT" "R6 不过"
end_case

# ---------------------------------------------------------------- R1/R2/R3 断言的完整性

begin_case "R5 / 移出记录不是保留（会删掉）：不过"
setup
r5_fakes
set_resp 'aws cloudformation describe-change-set' 'Remove:Record:Delete'
run_cmd bash "$SH" run R5
assert_exit "$RC" 1
assert_contains "$OUT" "R5 不过"
end_case

begin_case "R2 / 正反两个方向的每一刻都断言放行，U3 和退回的变更集恰好一项"
setup
set_resp 'aws cloudformation create-stack' arn:stack/rehearsal-r2/1
set_resp 'aws cloudformation create-change-set' arn:changeset/1
set_resp 'aws cloudformation describe-change-set' 'Modify:Db:False'
set_resp 'aws cloudformation describe-stack-resource' sg-1
set_resp 'aws ec2 describe-vpcs' vpc-1
set_resp 'aws ec2 authorize-security-group-ingress' sgr-1
mine
run_cmd bash "$SH" run R2
for item in 开始时内联规则放行 "退回：垫上临时规则后两条并存" "退回：删掉独立规则后靠临时规则放行" \
  "退回：内联规则恢复后两条并存" "U3 的变更集恰好一项、不替换" "退回内联的变更集恰好一项、不替换"; do
  assert_contains "$OUT" "$item"
done
end_case

begin_case "R3 / 退回的变更集也要恰好一项"
setup
set_resp 'aws cloudformation create-stack' arn:stack/rehearsal-r3/1
set_resp 'aws cloudformation create-change-set' arn:changeset/1
set_resp 'aws cloudformation describe-change-set' 'Modify:Listener:False'
set_resp 'aws cloudformation describe-stack-resource' phys-1
set_resp 'aws ec2 describe-vpcs' vpc-1
set_resp 'aws ec2 describe-subnets' "subnet-a${T}subnet-b"
set_resp 'aws acm import-certificate' arn:x:certificate/1
set_resp 'aws acm describe-certificate' 0A
set_resp 'aws elbv2 describe-load-balancers --load-balancer-arns' d.elb
set_resp 'openssl' 'serial=0A'
set_resp 'curl' 404
run_cmd bash "$SH" run R3
assert_contains "$OUT" "[通过] 退回默认的变更集恰好一项、不替换"
end_case

r3_openssl() { # 版本串
  set_resp 'aws cloudformation create-stack' arn:stack/rehearsal-r3/1
  set_resp 'aws cloudformation create-change-set' arn:changeset/1
  set_resp 'aws cloudformation describe-change-set' 'Modify:Listener:False'
  set_resp 'aws cloudformation describe-stack-resource' phys-1
  set_resp 'aws ec2 describe-vpcs' vpc-1
  set_resp 'aws ec2 describe-subnets' "subnet-a${T}subnet-b"
  set_resp 'aws acm import-certificate' arn:x:certificate/1
  set_resp 'aws acm describe-certificate' 0A
  set_resp 'aws elbv2 describe-load-balancers --load-balancer-arns' d.elb
  set_resp 'openssl' 'serial=0A'
  set_resp 'openssl version' "$1"
  set_resp 'curl' 404
  run_cmd bash "$SH" run R3
}

begin_case "R3 / LibreSSL 不认 -noservername：不带它"
setup
r3_openssl 'LibreSSL 3.3.6'
assert_called 'openssl s_client -connect d.elb:443'
assert_not_called '-noservername'
end_case

begin_case "R3 / OpenSSL 不带 SNI 时要写 -noservername"
setup
r3_openssl 'OpenSSL 4.1.1'
assert_called 'openssl s_client -connect d.elb:443 -noservername'
end_case

begin_case "R3 / 握手卡住：到时限算连不上，接着重试"
setup
export REHEARSAL_HANDSHAKE_TIMEOUT=2
mkdir -p "$CASE_DIR/hang"
# 第一次握手一直不返回，之后照常
printf '#!/bin/bash\nif [ "$1" = s_client ] && [ ! -e "%s" ]; then : >"%s"; exec sleep 40; fi\n# 真的 x509 会读完输入；假的不读，上游会吃到 SIGPIPE\n[ "$1" != x509 ] || cat >/dev/null\nexec "%s" "$@"\n' \
  "$CASE_DIR/hung" "$CASE_DIR/hung" "$TESTS_DIR/fakes/openssl" >"$CASE_DIR/hang/openssl"
chmod +x "$CASE_DIR/hang/openssl"
started=$SECONDS
PATH="$CASE_DIR/hang:$PATH" r3_openssl 'OpenSSL 4.1.1'
[ $((SECONDS - started)) -lt 30 ] || _fail "握手没有时限，用了 $((SECONDS - started)) 秒"
assert_contains "$OUT" "[通过] 换之前不带 SNI 拿到原默认证书"
unset REHEARSAL_HANDSHAKE_TIMEOUT
end_case

# ---------------------------------------------------------------- R7 秘书新栈的步 6 到步 10

R7_CHANGES_10='Modify:DbIngress:Conditional Modify:HostRule:False Modify:TargetGroup:False'

r7_fakes() {
  set_resp 'aws cloudformation create-stack*r7-a-*' arn:stack/rehearsal-r7-a/1
  set_resp 'aws cloudformation create-stack*r7-b-*' arn:stack/rehearsal-r7-b/1
  set_resp 'aws cloudformation create-change-set' arn:changeset/1
  # 依次：步 8、A 移出、步 9 导入、步 9 补输出、步 10、退回
  set_resp 'aws cloudformation describe-change-set*Replacement*' 'Add:DbIngress:-'
  add_resp 'aws cloudformation describe-change-set*Replacement*' 'Remove:Repo:Retain Remove:Secret:Retain Remove:TaskSg:Retain Remove:Tg:Retain'
  add_resp 'aws cloudformation describe-change-set*Replacement*' 'Import:AppDbSecret:- Import:Repository:- Import:TargetGroup:- Import:TaskSecurityGroup:-'
  add_resp 'aws cloudformation describe-change-set*Replacement*' ''
  add_resp 'aws cloudformation describe-change-set*Replacement*' "$R7_CHANGES_10"
  add_resp 'aws cloudformation describe-change-set*Replacement*' "$R7_CHANGES_10"
  set_resp 'aws cloudformation describe-change-set*Details*' 'SourceSecurityGroupId:Always:Static:ResourceReference'
  set_resp 'aws cloudformation describe-stack-resource' phys-1
  set_resp 'aws cloudformation describe-stacks*StackStatus,LastUpdatedTime*' "UPDATE_COMPLETE${T}t0"
  # 每次执行：先读执行前的时间，再看到进行中，再看到完成
  local i
  for i in 1 2; do
    add_resp 'aws cloudformation describe-stacks*StackStatus,LastUpdatedTime*' "UPDATE_IN_PROGRESS${T}t$i"
    add_resp 'aws cloudformation describe-stacks*StackStatus,LastUpdatedTime*' "UPDATE_COMPLETE${T}t$i"
    add_resp 'aws cloudformation describe-stacks*StackStatus,LastUpdatedTime*' "UPDATE_COMPLETE${T}t$i"
  done
  set_resp 'aws cloudformation describe-stacks*OutputKey*' 'AppDbSecretArn RepositoryUri TargetGroupArn TaskSecurityGroupId'
  set_resp 'aws cloudformation describe-stacks*].StackStatus*' UPDATE_COMPLETE
  set_resp 'aws cloudformation describe-stacks --stack-name arn:stack/rehearsal-r7-b/1 --query Stacks\[0].StackStatus' IMPORT_COMPLETE
  set_resp 'aws cloudformation detect-stack-drift' drift-1
  set_resp 'aws cloudformation describe-stack-drift-detection-status*DetectionStatus*' DETECTION_COMPLETE
  set_resp 'aws cloudformation describe-stack-drift-detection-status*StackDriftStatus*' IN_SYNC
  set_resp 'aws secretsmanager list-secret-version-ids' ver-1
  set_resp 'aws ec2 describe-vpcs' vpc-1
  set_resp 'aws ec2 describe-subnets' "subnet-a${T}subnet-b"
  set_resp 'aws ec2 describe-security-group-rules' sgr-1
  set_resp 'aws elbv2 describe-rules' 'arn:rule/1 phys-1'
  set_resp 'aws elbv2 describe-load-balancers --load-balancer-arns' d.elb
  set_resp 'aws acm import-certificate' arn:x:certificate/1
  set_resp 'openssl' ''
  set_resp 'curl' 503
}

run_r7() {
  export REHEARSAL_WATCH_INTERVAL=0
  run_cmd bash "$SH" run R7
}

begin_case "R7 / 一切如设想：通过，步 10 的变更集和规则细节写进结果"
setup
r7_fakes
run_r7
assert_exit "$RC" 0
assert_contains "$OUT" "R7 通过"
assert_contains "$OUT" "DbIngress 的 Replacement：Conditional"
assert_contains "$OUT" "HostRule 的 Replacement：False"
assert_contains "$OUT" "SourceSecurityGroupId:Always:Static:ResourceReference"
assert_line_order "create-stack --stack-name rehearsal-r7-a-0000000001" "create-stack --stack-name rehearsal-r7-b-0000000001" \
  "change-set-type IMPORT" "execute-change-set"
assert_contains "$(cat "$REHEARSAL_STATE/records.tsv")" "stackname${T}rehearsal-r7-b-0000000001"
assert_contains "$(cat "$REHEARSAL_STATE/records.tsv")" "certname${T}rehearsal-r7-site-0000000001.example.com"
end_case

begin_case "R7 / 用的是秘书的模板：只改证书来源和默认值，参数都在模板里声明过"
setup
r7_fakes
run_r7
all="$(cat "$FAKE_FILES"/*)"
assert_contains "$all" 'SourceSecurityGroupId: !Ref TaskSecurityGroupId'
assert_contains "$all" 'SourceSecurityGroupId: !Ref TaskSecurityGroup'
assert_contains "$all" 'CertificateArn: !Ref CertificateArn'
bad="$(cat "$FAKE_FILES"/* | grep -E 'mysecretary\.curryxu\.com|Default: mysecretary$|AWS::CertificateManager::Certificate$' || true)"
[ -z "$bad" ] || _fail "模板里还有：$bad"
run_cmd python3 -I "$TESTS_DIR/r7_params.py" "$FAKE_FILES"
assert_exit "$RC" 0
end_case

begin_case "R7 / 更新过程中数据库规则缺了一次：不过"
setup
r7_fakes
set_resp 'aws ec2 describe-security-group-rules' sgr-1
add_resp 'aws ec2 describe-security-group-rules' ''
add_resp 'aws ec2 describe-security-group-rules' sgr-1
run_r7
assert_exit "$RC" 1
assert_contains "$OUT" "[不过] 步 10：过程中 5432 规则每次都查得到"
end_case

begin_case "R7 / 过程中查监听器规则失败：那一刻不知道，不能算在"
setup
r7_fakes
set_resp 'aws elbv2 describe-rules' 'arn:rule/1 phys-1'
add_resp 'aws elbv2 describe-rules' 'Throttling' 254
add_resp 'aws elbv2 describe-rules' 'arn:rule/1 phys-1'
run_r7
assert_exit "$RC" 1
assert_contains "$OUT" "[不过] 步 10：过程中主机名规则每次都查得到"
end_case

begin_case "R7 / 执行完规则编号变了：不过"
setup
r7_fakes
set_resp 'aws ec2 describe-security-group-rules' sgr-1
add_resp 'aws ec2 describe-security-group-rules' sgr-2
run_r7
assert_exit "$RC" 1
assert_contains "$OUT" "[不过] 步 10：5432 规则编号不变"
end_case

begin_case "R7 / 步 10 要替换导入的资源：不过"
setup
R7_CHANGES_10='Modify:AppDbSecret:True Modify:DbIngress:False Modify:HostRule:False' r7_fakes
run_r7
assert_contains "$OUT" "[不过] 步 10：4 个导入资源都不替换"
end_case

begin_case "R7 / 步 10 是“无变更”：判不过，但照样走完"
setup
r7_fakes
local_wait='aws cloudformation wait change-set-create-complete'
set_resp "$local_wait" ''
for _ in 1 2 3; do add_resp "$local_wait" ''; done
add_resp "$local_wait" 'Waiter failed' 255
add_resp "$local_wait" 'Waiter failed' 255
set_resp 'aws cloudformation describe-change-set*StatusReason*' "The submitted information didn't contain changes."
run_r7
assert_exit "$RC" 1
assert_contains "$OUT" "[不过] 步 10：变更集有变更可执行"
assert_contains "$OUT" "退回：密钥当前版本不变"
end_case

# ---------------------------------------------------------------- 安全组互相引用

# TaskSg 保留下来后仍引用 AlbSg：不先撤规则，删 AlbSg 所在的栈会一直重试
begin_case "清理 / 删栈之前先撤记录里安全组互相引用的规则"
setup
mine
records stack arn:stack/rehearsal-a sg sg-alb sg sg-task
set_resp 'aws ec2 describe-security-group-rules*Values=sg-task' "sgr-9${T}sg-alb${T}"$'\n'"sgr-8${T}sg-other"
run_cmd bash "$SH" cleanup
assert_exit "$RC" 0
assert_line_order 'revoke-security-group-ingress --group-id sg-task --security-group-rule-ids sgr-9' 'delete-stack'
assert_not_called 'sgr-8'
end_case

begin_case "清理 / 查引用关系抖了一次：下一轮重查再撤"
setup
mine
records sg sg-alb sg sg-task
set_resp 'aws ec2 describe-security-group-rules*Values=sg-task' 'Throttling' 254
add_resp 'aws ec2 describe-security-group-rules*Values=sg-task' "sgr-9${T}sg-alb"
set_resp 'aws ec2 delete-security-group --group-id sg-task' 'DependencyViolation' 254
add_resp 'aws ec2 delete-security-group --group-id sg-task' ''
run_cmd bash "$SH" cleanup
assert_exit "$RC" 0
assert_called 'revoke-security-group-ingress --group-id sg-task --security-group-rule-ids sgr-9'
end_case

begin_case "清理 / 引用规则所在的安全组不是自己的：不撤"
setup
records sg sg-alb sg sg-prod
set_resp 'aws ec2 describe-security-groups*--group-ids' mysecretary-db
set_resp 'aws ec2 describe-security-group-rules*Values=sg-prod' "sgr-9${T}sg-alb"
run_cmd bash "$SH" cleanup
assert_exit "$RC" 1
assert_not_called 'revoke-'
end_case

# ---------------------------------------------------------------- 查询

begin_case "查询 / 每条 --query 用真 jmespath 跑过空值和缺字段"
run_cmd uv run --no-project --with jmespath==1.0.1 python -I "$TESTS_DIR/queries.py"
assert_exit "$RC" 0
end_case

harness_summary
