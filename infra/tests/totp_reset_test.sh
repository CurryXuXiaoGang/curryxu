# shellcheck shell=bash
# 由 run.sh source。

_TOTP="$INFRA_DIR/totp-reset.sh"
_TOTP_TASK=arn:aws:ecs:ap-southeast-1:123456789012:task/mysecretary/task0001
_TOTP_TD=arn:aws:ecs:ap-southeast-1:123456789012:task-definition/curryxu-com-migrate:7
# alice@example.com 的 SHA-256
_TOTP_HASH=ff8d9819fc0e12bf0d24892e45987e249a28dce836a85cad60e28eaaa8c6d976

_totp_responses() {
  local pair
  for pair in RepositoryUri=123456789012.dkr.ecr.ap-southeast-1.amazonaws.com/curryxu-com-auth \
    SubnetIds=subnet-a,subnet-b ClusterName=mysecretary DbHost=db.example.internal \
    DbSecretArn=arn:secret:curryxu/db-x TaskSecurityGroupId=sg-task \
    ExecutionRoleArn=arn:aws:iam::123456789012:role/execution LogGroupName=/ecs/curryxu-com/auth; do
    set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-base*OutputKey==*'${pair%%=*}'*" \
      "${pair#*=}"
  done
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-migrate*OutputKey==*'TaskDefinitionArn'*" \
    "$_TOTP_TD"
  set_resp 'aws ecs run-task' "$_TOTP_TASK"
  set_resp 'aws ecs wait tasks-stopped' ''
  set_resp 'aws ecs describe-tasks' 0
}

_totp_begin() {
  begin_case "$1"
  fixture totp _totp_responses
}

# 邮箱（任何大小写）不进 AWS 调用和输出，输出不带 ARN 和账号号码
_totp_no_leak() {
  _slurp "$FAKE_LOG"
  local seen="$OUT$_DATA" word
  for word in alice Alice ALICE example.com EXAMPLE.COM; do
    assert_output_lacks "$seen" "$word"
  done
  assert_output_lacks "$OUT" 'arn:'
  assert_output_lacks "$OUT" 123456789012
}

# 结果不明时：照实说，给出查日志的办法，不说没改
_totp_unsure() {
  assert_contains "$OUT" '不确定有没有清除'
  assert_output_lacks "$OUT" '什么都没改'
  assert_contains "$OUT" "aws logs filter-log-events --region ap-southeast-1 --log-group-name /ecs/curryxu-com/auth --log-stream-name-prefix migrate/migrate/$1 --start-time "
  assert_contains "$OUT" 'totp_cleared'
  assert_contains "$OUT" '重跑是安全的'
  assert_not_called 'aws logs'
}

_totp_begin "运维清除两步验证 / 找回账号：用迁移任务定义覆盖命令和环境变量，只传邮箱摘要"
run_cmd bash "$_TOTP" '  Alice@EXAMPLE.com '
assert_exit "$RC" 0
assert_line_order "ecs run-task --cluster mysecretary --task-definition $_TOTP_TD" \
  "ecs wait tasks-stopped --cluster mysecretary --tasks $_TOTP_TASK" \
  "ecs describe-tasks --cluster mysecretary --tasks $_TOTP_TASK"
assert_called "--overrides {\"containerOverrides\":[{\"name\":\"migrate\",\"command\":[\"node\",\"dist/totp-reset.js\"],\"environment\":[{\"name\":\"TOTP_RESET_EMAIL_SHA256\",\"value\":\"$_TOTP_HASH\"}]}]}"
assert_called 'subnets=[subnet-a,subnet-b],securityGroups=[sg-task],assignPublicIp=ENABLED'
assert_called '--launch-type FARGATE'
assert_not_called 'cloudformation deploy'
assert_contains "$OUT" 'task0001'
_totp_no_leak
end_case

for _code in 1 137 None; do
  _totp_begin "运维清除两步验证 / 账号不存在：任务退出码 ${_code} 时非零"
  set_resp 'aws ecs describe-tasks' "$_code"
  run_cmd bash "$_TOTP" alice@example.com
  assert_exit "$RC" 1
  assert_contains "$OUT" "退出码 ${_code}"
  _totp_unsure task0001
  _totp_no_leak
  end_case
done

_totp_begin "运维清除两步验证：任务没起来时非零"
set_resp 'aws ecs run-task' None
run_cmd bash "$_TOTP" alice@example.com
assert_exit "$RC" 1
assert_not_called 'ecs wait tasks-stopped'
assert_contains "$OUT" '什么都没改'
_totp_no_leak
end_case

_totp_begin "运维清除两步验证：等任务超时时非零"
set_resp 'aws ecs wait tasks-stopped' 'Waiter TasksStopped failed' 255
run_cmd bash "$_TOTP" alice@example.com
assert_exit "$RC" 1
assert_contains "$OUT" '可能还在运行'
assert_not_called 'ecs describe-tasks'
_totp_unsure task0001
_totp_no_leak
end_case

_totp_begin "运维清除两步验证：启动结果不明时不说没改"
set_resp 'aws ecs run-task' 'Read timeout on endpoint URL' 255
run_cmd bash "$_TOTP" alice@example.com
assert_exit "$RC" 1
assert_not_called 'ecs wait tasks-stopped'
_totp_unsure ''
_totp_no_leak
end_case

_totp_begin "运维清除两步验证：读不到退出码时不说没改"
set_resp 'aws ecs describe-tasks' 'An error occurred (ServerException)' 255
run_cmd bash "$_TOTP" alice@example.com
assert_exit "$RC" 1
_totp_unsure task0001
_totp_no_leak
end_case

_totp_begin "运维清除两步验证：参数不对时什么都不调用"
for _bad in '' 'alice' '   '; do
  run_cmd bash "$_TOTP" "$_bad"
  assert_exit "$RC" 1
  assert_contains "$OUT" '用法'
done
run_cmd bash "$_TOTP"
assert_exit "$RC" 1
run_cmd bash "$_TOTP" alice@example.com bob@example.com
assert_exit "$RC" 1
assert_not_called 'aws '
end_case
