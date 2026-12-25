#!/usr/bin/env bash
# shellcheck disable=SC2034  # 变量跨文件使用：本文件与 lib/auth.sh
# 发布登录服务：构建推送镜像 → 迁移数据库 → 更新服务。任一步失败即停，可重跑。
# 不做线上检查（由工作流接着跑 smoke.sh，不过就手动 rollback-auth.sh）。
# 用法：release-auth.sh <8 位提交号>
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"
# shellcheck source=lib/auth.sh
. "$(dirname "$0")/lib/auth.sh"

INFRA_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(dirname "$INFRA_DIR")/apps/auth"

# 标签不可变：已经在仓库里就是这个版本，不重新构建
push_image() {
  if image_exists "$1"; then
    log "版本 $1 的镜像已在仓库里，跳过构建和推送"
    return 0
  fi
  require_cmd docker
  aws_cli ecr get-login-password |
    with_timeout 60 docker login --username AWS --password-stdin "${repo_uri%%/*}" >/dev/null ||
    die "登录镜像仓库失败"
  log "构建镜像（版本 $1，linux/arm64）"
  with_timeout 1800 docker build --platform linux/arm64 -t "${repo_uri}:$1" "$APP_DIR" || die "构建镜像失败"
  log "推送镜像"
  with_timeout 900 docker push "${repo_uri}:$1" || die "推送镜像失败"
}

# 迁移单独一个栈：不动线上服务就能注册新镜像的任务定义并运行
migrate() {
  local task_definition task task_id code
  prepare_stack "$MIGRATE_STACK"
  log "部署栈 ${MIGRATE_STACK}（版本 $1）"
  cfn_deploy "$MIGRATE_STACK" "$INFRA_DIR/cfn/migrate.yaml" \
    "RepositoryUri=${repo_uri}" \
    "ImageTag=$1" \
    "ExecutionRoleArn=${execution_role}" \
    "LogGroupName=${log_group}" \
    "DbHost=${db_host}" \
    "DbSecretArn=${db_secret}" || die "部署 ${MIGRATE_STACK} 失败，服务没有改动"
  task_definition="$(stack_output "$MIGRATE_STACK" TaskDefinitionArn)"

  log "运行数据库迁移任务"
  task="$(aws_cli ecs run-task --cluster "$cluster" --task-definition "$task_definition" \
    --launch-type FARGATE --propagate-tags TASK_DEFINITION \
    --network-configuration "awsvpcConfiguration={subnets=[${subnets}],securityGroups=[${security_group}],assignPublicIp=ENABLED}" \
    --query 'tasks[0].taskArn' --output text)" || die "启动迁移任务失败，服务没有改动"
  # 起不来时 run-task 照样退出 0，只是没有任务
  case "$task" in
    "" | None) die "迁移任务没有启动，服务没有改动" ;;
  esac
  task_id="${task##*/}"
  aws_cli ecs wait tasks-stopped --cluster "$cluster" --tasks "$task" ||
    die "等迁移任务 ${task_id} 停止超时，它可能还在运行；服务没有改动"
  code="$(aws_cli ecs describe-tasks --cluster "$cluster" --tasks "$task" \
    --query "tasks[0].containers[?name=='migrate'].exitCode | [0]" --output text)" ||
    die "查不到迁移任务 ${task_id} 的结果，服务没有改动"
  [ "$code" = 0 ] ||
    die "迁移失败（任务 ${task_id}，退出码 ${code}），服务没有改动。日志：${log_group} 里的流 migrate/migrate/${task_id}"
  log "迁移完成"
}

main() {
  require_tag release-auth.sh "$@"
  require_cmd aws
  local repo_uri cluster subnets security_group execution_role log_group db_host db_secret
  read_base
  push_image "$1"
  migrate "$1"
  deploy_app "$1"
}

main "$@"
