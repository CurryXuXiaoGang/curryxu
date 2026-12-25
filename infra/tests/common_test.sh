# shellcheck shell=bash
# 由 run.sh source；用例里调用 common.sh 的函数放在子进程里，die 不会结束整个套件。

in_common() {
  run_cmd bash -c 'set -euo pipefail; . "$0"; "$@"' "$INFRA_DIR/lib/common.sh" "$@"
}

begin_case "stack_output 读到指定键"
set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-base' 'repo.example/curryxu-com-auth'
in_common stack_output curryxu-com-base RepositoryUri
assert_exit "$RC" 0
assert_contains "$OUT" 'repo.example/curryxu-com-auth'
assert_called "OutputKey=='RepositoryUri'"
assert_called '--cli-connect-timeout 10 --cli-read-timeout 60'
end_case

begin_case "stack_output 缺少该键时失败"
set_resp 'aws cloudformation describe-stacks' 'None'
in_common stack_output curryxu-com-base Nope
assert_exit "$RC" 1
assert_contains "$OUT" 'Nope'
end_case

begin_case "stack_status 栈不存在时为 NONE"
set_resp 'aws cloudformation describe-stacks' \
  'An error occurred (ValidationError) when calling the DescribeStacks operation: Stack with id x does not exist' 254
in_common stack_status x
assert_exit "$RC" 0
assert_contains "$OUT" 'NONE'
assert_output_lacks "$OUT" 'does not exist'
end_case

begin_case "stack_status 打印现有状态"
set_resp 'aws cloudformation describe-stacks' 'UPDATE_COMPLETE'
in_common stack_status x
assert_exit "$RC" 0
assert_contains "$OUT" 'UPDATE_COMPLETE'
assert_called '--cli-connect-timeout 10 --cli-read-timeout 60'
end_case

begin_case "stack_status 不把 stderr 的告警混进状态"
set_resp 'aws cloudformation describe-stacks' 'CREATE_COMPLETE'
set_stderr 'aws cloudformation describe-stacks' 'DeprecationWarning: noisy'
run_cmd bash -c '. "$0"; printf "<%s>" "$(stack_status x)"' "$INFRA_DIR/lib/common.sh"
assert_contains "$OUT" '<CREATE_COMPLETE>'
[ -z "$(ls -A "$TMPDIR")" ] || _fail "留下了临时文件"
end_case

begin_case "stack_status 其他错误时失败而不是当成不存在"
set_resp 'aws cloudformation describe-stacks' 'AccessDenied' 254
in_common stack_status x
assert_exit "$RC" 1
assert_contains "$OUT" 'AccessDenied'
assert_output_lacks "$OUT" 'NONE'
end_case

begin_case "cfn_deploy 传全部参数"
set_resp 'aws cloudformation deploy' ''
in_common cfn_deploy curryxu-com-base t.yaml A=1 B=2
assert_exit "$RC" 0
assert_called '--stack-name curryxu-com-base --template-file t.yaml'
assert_called '--parameter-overrides A=1 B=2'
assert_called '--no-fail-on-empty-changeset'
assert_called '--tags Project=curryxu-com'
assert_called '--capabilities CAPABILITY_NAMED_IAM'
assert_called '--cli-connect-timeout 10 --cli-read-timeout 60'
end_case

begin_case "cfn_deploy 没有参数时不带 --parameter-overrides"
set_resp 'aws cloudformation deploy' ''
in_common cfn_deploy s t.yaml
assert_exit "$RC" 0
assert_not_called '--parameter-overrides'
end_case

begin_case "cfn_deploy 部署失败时返回非零"
set_resp 'aws cloudformation deploy' 'boom' 255
in_common cfn_deploy s t.yaml A=1
assert_exit "$RC" 255
end_case

begin_case "区域固定 ap-southeast-1"
run_cmd env AWS_REGION=us-east-1 bash -c '. "$0"; echo "$AWS_REGION $AWS_DEFAULT_REGION"' "$INFRA_DIR/lib/common.sh"
assert_contains "$OUT" 'ap-southeast-1 ap-southeast-1'
end_case

begin_case "require_cmd 缺命令时失败并指出名字"
in_common require_cmd bash no-such-command-xyz
assert_exit "$RC" 1
assert_contains "$OUT" 'no-such-command-xyz'
end_case
