# shellcheck shell=bash
# 由 run.sh source。

RELEASE_AUTH="$INFRA_DIR/release-auth.sh"
ROLLBACK_AUTH="$INFRA_DIR/rollback-auth.sh"
export RELEASE_POLL_SECONDS=0 RELEASE_POLL_TRIES=3
_TAG=0a1b2c3d
_REPO=123456789012.dkr.ecr.ap-southeast-1.amazonaws.com/curryxu-com-auth
_TASK=arn:aws:ecs:ap-southeast-1:123456789012:task/mysecretary/task0001
_MIGRATE_TD=arn:aws:ecs:ap-southeast-1:123456789012:task-definition/curryxu-com-migrate:7
_APP_TD=arn:aws:ecs:ap-southeast-1:123456789012:task-definition/curryxu-com-auth:7
_OLD_TD=arn:aws:ecs:ap-southeast-1:123456789012:task-definition/curryxu-com-auth:6

_auth_output() {
  set_resp "aws cloudformation describe-stacks --stack-name $1*OutputKey==*'$2'*" "$3"
}

# 镜像还不在仓库里，之后每一步都成功
_auth_responses() {
  local pair
  for pair in RepositoryUri="$_REPO" SubnetIds=subnet-a,subnet-b ClusterName=mysecretary \
    DbHost=db.example.internal DbSecretArn=arn:secret:curryxu/db-x AuthSecretArn=arn:secret:curryxu-com/auth-x \
    TargetGroupArn=arn:tg TaskSecurityGroupId=sg-task ExecutionRoleArn=arn:role/execution \
    TaskRoleArn=arn:role/task LogGroupName=/ecs/curryxu-com/auth; do
    _auth_output curryxu-com-base "${pair%%=*}" "${pair#*=}"
  done
  set_resp 'aws ecr describe-images --repository-name curryxu-com-auth' \
    'An error occurred (ImageNotFoundException) when calling the DescribeImages operation' 254
  set_resp 'aws ecr get-login-password' password
  set_resp 'docker' ''
  set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-migrate*StackStatus*' UPDATE_COMPLETE
  set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-app*StackStatus*' UPDATE_COMPLETE
  set_resp 'aws cloudformation deploy' ''
  _auth_output curryxu-com-migrate TaskDefinitionArn "$_MIGRATE_TD"
  set_resp 'aws ecs run-task' "$_TASK"
  set_resp 'aws ecs wait tasks-stopped' ''
  set_resp 'aws ecs describe-tasks' 0
  _auth_output curryxu-com-app TaskDefinitionArn "$_APP_TD"
  set_resp 'aws ecs wait services-stable' ''
  set_resp 'aws ecs describe-services' "$_APP_TD"$'\t'COMPLETED
}

auth_fixture() {
  fixture auth _auth_responses
}

_image_present() {
  set_resp 'aws ecr describe-images --repository-name curryxu-com-auth' '{}'
}

_DEPLOY_MIGRATE='cloudformation deploy --stack-name curryxu-com-migrate'
_DEPLOY_APP='cloudformation deploy --stack-name curryxu-com-app'

_assert_all_params() {
  local line params p
  line="$(grep -F "cloudformation deploy --stack-name curryxu-com-$1 " "$FAKE_LOG")"
  params="$(awk '/^Parameters:/ {f=1; next} /^[A-Za-z]/ {f=0} f && /^  [A-Za-z0-9]+:/ {sub(":", "", $1); print $1}' \
    "$INFRA_DIR/cfn/$1.yaml")"
  [ -n "$params" ] || _fail "没解析到 $1 模板参数"
  for p in $params; do
    assert_contains "$line" " $p="
  done
}

begin_case "正常发布的顺序"
auth_fixture
run_cmd bash "$RELEASE_AUTH" "$_TAG"
assert_exit "$RC" 0
assert_line_order "docker login --username AWS --password-stdin ${_REPO%%/*}" \
  "docker build --platform linux/arm64 -t $_REPO:$_TAG $REPO_ROOT/apps/auth" \
  "docker push $_REPO:$_TAG" \
  "$_DEPLOY_MIGRATE" \
  "ecs run-task --cluster mysecretary --task-definition $_MIGRATE_TD" \
  "ecs wait tasks-stopped --cluster mysecretary --tasks $_TASK" \
  "ecs describe-tasks --cluster mysecretary --tasks $_TASK" \
  "$_DEPLOY_APP" \
  "ecs wait services-stable --cluster mysecretary --services curryxu-com-auth" \
  "ecs describe-services --cluster mysecretary --services curryxu-com-auth"
assert_called 'subnets=[subnet-a,subnet-b],securityGroups=[sg-task],assignPublicIp=ENABLED'
# 仓库可能公开，Actions 日志随之公开：输出里不带账号号码
assert_output_lacks "$OUT" 123456789012
end_case

begin_case "传了模板的每个参数"
auth_fixture
_image_present
run_cmd bash "$RELEASE_AUTH" "$_TAG"
assert_exit "$RC" 0
_assert_all_params migrate
_assert_all_params app
assert_called "ImageTag=$_TAG"
end_case

begin_case "标签已在仓库时不构建"
auth_fixture
_image_present
run_cmd bash "$RELEASE_AUTH" "$_TAG"
assert_exit "$RC" 0
assert_not_called 'docker '
assert_called "$_DEPLOY_APP"
end_case

begin_case "查镜像出别的错时停下"
auth_fixture
set_resp 'aws ecr describe-images --repository-name curryxu-com-auth' 'AccessDeniedException' 254
run_cmd bash "$RELEASE_AUTH" "$_TAG"
assert_exit "$RC" 1
assert_not_called 'docker '
assert_not_called 'cloudformation deploy'
end_case

for _step in build push; do
  begin_case "${_step} 失败时不做后续步骤"
  auth_fixture
  set_resp "docker ${_step}" 'boom' 1
  run_cmd bash "$RELEASE_AUTH" "$_TAG"
  assert_exit "$RC" 1
  assert_not_called 'cloudformation deploy'
  assert_not_called 'ecs run-task'
  end_case
done

begin_case "migrate 栈部署失败时不运行任务"
auth_fixture
_image_present
set_resp "aws $_DEPLOY_MIGRATE" 'Failed to create/update the stack' 255
run_cmd bash "$RELEASE_AUTH" "$_TAG"
assert_exit "$RC" 1
assert_not_called 'ecs run-task'
assert_not_called "$_DEPLOY_APP"
end_case

begin_case "迁移任务没起来时不部署 app"
auth_fixture
_image_present
set_resp 'aws ecs run-task' None
run_cmd bash "$RELEASE_AUTH" "$_TAG"
assert_exit "$RC" 1
assert_not_called 'ecs wait tasks-stopped'
assert_not_called "$_DEPLOY_APP"
end_case

begin_case "迁移任务超时没停时不部署 app"
auth_fixture
_image_present
set_resp 'aws ecs wait tasks-stopped' 'Waiter TasksStopped failed' 255
run_cmd bash "$RELEASE_AUTH" "$_TAG"
assert_exit "$RC" 1
assert_not_called "$_DEPLOY_APP"
end_case

for _code in 1 None; do
  begin_case "迁移失败（退出码 ${_code}）时不部署 app"
  auth_fixture
  _image_present
  set_resp 'aws ecs describe-tasks' "$_code"
  run_cmd bash "$RELEASE_AUTH" "$_TAG"
  assert_exit "$RC" 1
  assert_contains "$OUT" '迁移失败'
  assert_contains "$OUT" 'task0001'
  assert_not_called "$_DEPLOY_APP"
  end_case
done

begin_case "app 栈部署失败时非零"
auth_fixture
_image_present
set_resp "aws $_DEPLOY_APP" 'Failed to create/update the stack' 255
run_cmd bash "$RELEASE_AUTH" "$_TAG"
assert_exit "$RC" 1
assert_not_called 'ecs wait services-stable'
end_case

begin_case "新版本起不来：主部署是旧任务定义"
auth_fixture
_image_present
set_resp 'aws ecs describe-services' "$_OLD_TD"$'\t'COMPLETED
run_cmd bash "$RELEASE_AUTH" "$_TAG"
assert_exit "$RC" 1
assert_contains "$OUT" '没有运行这次的版本'
end_case

begin_case "主部署一直 IN_PROGRESS 时有限次重试后失败"
auth_fixture
_image_present
set_resp 'aws ecs describe-services' "$_APP_TD"$'\t'IN_PROGRESS
run_cmd bash "$RELEASE_AUTH" "$_TAG"
assert_exit "$RC" 1
assert_line_order 'ecs describe-services' 'ecs describe-services' 'ecs describe-services'
end_case

begin_case "首次创建失败的两个栈先删再建"
auth_fixture
_image_present
for _s in migrate app; do
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-${_s}*StackStatus*" ROLLBACK_COMPLETE
  set_resp "aws cloudformation delete-stack --stack-name curryxu-com-${_s}" ''
  set_resp "aws cloudformation wait stack-delete-complete --stack-name curryxu-com-${_s}" ''
done
run_cmd bash "$RELEASE_AUTH" "$_TAG"
assert_exit "$RC" 0
assert_line_order 'delete-stack --stack-name curryxu-com-migrate' 'wait stack-delete-complete' "$_DEPLOY_MIGRATE" \
  'delete-stack --stack-name curryxu-com-app' 'wait stack-delete-complete' "$_DEPLOY_APP"
end_case

begin_case "rollback-auth 只部署 app"
auth_fixture
_image_present
run_cmd bash "$ROLLBACK_AUTH" "$_TAG"
assert_exit "$RC" 0
_assert_all_params app
assert_called "ImageTag=$_TAG"
assert_not_called 'ecs run-task'
assert_not_called "$_DEPLOY_MIGRATE"
assert_not_called 'docker '
end_case

begin_case "rollback-auth 版本不存在时不部署"
auth_fixture
run_cmd bash "$ROLLBACK_AUTH" "$_TAG"
assert_exit "$RC" 1
assert_contains "$OUT" '不存在'
assert_not_called 'cloudformation deploy'
assert_not_called 'delete-stack'
assert_not_called 'docker '
end_case

begin_case "版本号写错时什么都不调用"
for _script in "$RELEASE_AUTH" "$ROLLBACK_AUTH"; do
  for _bad in '' 0a1b2c3 0A1B2C3D 0a1b2c3d4 latest; do
    run_cmd bash "$_script" "$_bad"
    assert_exit "$RC" 1
    assert_contains "$OUT" '用法'
  done
done
assert_not_called 'aws '
end_case

for _script in "$RELEASE_AUTH" "$ROLLBACK_AUTH"; do
  begin_case "$(basename "$_script") 把站长编号传给 app 栈，输出里不出现"
  auth_fixture
  _image_present
  run_cmd env AUTH_OWNER_ACCOUNT_ID=424242 bash "$_script" "$_TAG"
  assert_exit "$RC" 0
  assert_called 'OwnerAccountId=424242'
  assert_output_lacks "$OUT" 424242
  end_case

  begin_case "$(basename "$_script") 没有站长编号时传空值，把原来的清掉"
  auth_fixture
  _image_present
  run_cmd env -u AUTH_OWNER_ACCOUNT_ID bash "$_script" "$_TAG"
  assert_exit "$RC" 0
  assert_called 'OwnerAccountId= --cli-connect-timeout'
  end_case
done
