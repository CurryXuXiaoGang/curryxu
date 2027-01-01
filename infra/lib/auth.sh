# shellcheck shell=bash
# shellcheck disable=SC2034  # 变量跨文件使用：本文件与 lib/auth.sh
# release-auth.sh 与 rollback-auth.sh 共用，须在 common.sh 之后 source。
# 这两个脚本在 CI 里用 curryxu-com-ci 角色运行：共用资源的值只从 base 栈输出取，不查别的栈。
# 仓库可能公开，Actions 日志随之公开：不打印 ARN 和仓库地址（带账号号码）。

BASE_STACK=curryxu-com-base
MIGRATE_STACK=curryxu-com-migrate
APP_STACK=curryxu-com-app
# 与 secrets.sh 重启的服务一致
SERVICE=curryxu-com-auth
ECR_NAME=curryxu-com-auth
POLL_SECONDS="${RELEASE_POLL_SECONDS:-10}"
POLL_TRIES="${RELEASE_POLL_TRIES:-30}"

# 标签在仓库里返回 0，不在返回 1，查不了就停下
image_exists() {
  local err
  err="$(aws_cli ecr describe-images --repository-name "$ECR_NAME" --image-ids "imageTag=$1" 2>&1 >/dev/null)" &&
    return 0
  case "$err" in
    *ImageNotFoundException*) return 1 ;;
    *) die "查询镜像仓库 ${ECR_NAME} 失败：${err}" ;;
  esac
}

# 读出 migrate、app 两栈共用的值
read_base() {
  repo_uri="$(stack_output "$BASE_STACK" RepositoryUri)"
  cluster="$(stack_output "$BASE_STACK" ClusterName)"
  subnets="$(stack_output "$BASE_STACK" SubnetIds)"
  security_group="$(stack_output "$BASE_STACK" TaskSecurityGroupId)"
  execution_role="$(stack_output "$BASE_STACK" ExecutionRoleArn)"
  log_group="$(stack_output "$BASE_STACK" LogGroupName)"
  db_host="$(stack_output "$BASE_STACK" DbHost)"
  db_secret="$(stack_output "$BASE_STACK" DbSecretArn)"
}

# 参数是镜像标签；先调用 read_base
deploy_app() {
  local auth_secret target_group task_role task_definition line deployed state try=1
  auth_secret="$(stack_output "$BASE_STACK" AuthSecretArn)"
  target_group="$(stack_output "$BASE_STACK" TargetGroupArn)"
  task_role="$(stack_output "$BASE_STACK" TaskRoleArn)"

  prepare_stack "$APP_STACK"
  log "部署栈 ${APP_STACK}（版本 $1）"
  cfn_deploy "$APP_STACK" "$INFRA_DIR/cfn/app.yaml" \
    "ClusterName=${cluster}" \
    "SubnetIds=${subnets}" \
    "TaskSecurityGroupId=${security_group}" \
    "TargetGroupArn=${target_group}" \
    "RepositoryUri=${repo_uri}" \
    "ImageTag=$1" \
    "ExecutionRoleArn=${execution_role}" \
    "TaskRoleArn=${task_role}" \
    "LogGroupName=${log_group}" \
    "DbHost=${db_host}" \
    "DbSecretArn=${db_secret}" \
    "AuthSecretArn=${auth_secret}" \
    "OwnerAccountId=${AUTH_OWNER_ACCOUNT_ID:-}" ||
    die "发布失败，原因见 describe-stack-events 与服务事件；原来在运行的版本继续服务"

  task_definition="$(stack_output "$APP_STACK" TaskDefinitionArn)"
  aws_cli ecs wait services-stable --cluster "$cluster" --services "$SERVICE" ||
    die "等服务稳定超时或失败"
  # 断路器回滚后服务一样是「稳定」的，要看主部署是不是这次的任务定义
  while :; do
    line="$(aws_cli ecs describe-services --cluster "$cluster" --services "$SERVICE" \
      --query "services[0].deployments[?status=='PRIMARY'] | [0].[taskDefinition,rolloutState]" \
      --output text)" || die "查询服务 ${SERVICE} 失败"
    read -r deployed state <<<"$line"
    [ "$deployed" = "$task_definition" ] || break
    [ "$state" != COMPLETED ] || {
      log "版本 $1 已在运行"
      return 0
    }
    # 服务稳定后 rolloutState 可能稍晚才变
    [ "$state" = IN_PROGRESS ] && [ "$try" -lt "$POLL_TRIES" ] || break
    try=$((try + 1))
    sleep "$POLL_SECONDS"
  done
  die "服务 ${SERVICE} 没有运行这次的版本 $1（可能已被断路器回滚）"
}
