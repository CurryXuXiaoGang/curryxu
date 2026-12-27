#!/usr/bin/env bash
# shellcheck disable=SC2034  # 变量跨文件使用：本文件与 lib/auth.sh
# 清除一个账号的两步验证（验证器和恢复码都丢了时用），owner 在本机运行，身份 curryxu。
# 用法：totp-reset.sh <邮箱>
# 删掉它的密钥、恢复码和全部会话，解除账号锁定。用发布时部署的迁移任务定义跑一次性任务；
# 只把邮箱的 SHA-256 传给任务：邮箱不进 AWS 记录和日志。
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"
# shellcheck source=lib/auth.sh
. "$(dirname "$0")/lib/auth.sh"

# 和登录服务存邮箱时一样先去首尾空白、转小写。邮箱经标准输入传，不进进程参数
email_hash() {
  printf '%s' "$1" | python3 -I -c '
import hashlib, sys
email = sys.stdin.buffer.read().decode().strip().lower()
if "@" not in email:
    sys.exit(1)
print(hashlib.sha256(email.encode()).hexdigest())'
}

# 参数：原因。任务可能已经跑了（或正在跑）时用：不能说没改，告诉 owner 怎么自己确认。
# 读 main 的 log_group、since、task_id
unsure() {
  die "不确定有没有清除：$1
确认方法（任务和日志可能有延迟，没查到就过几分钟再查）：
  aws logs filter-log-events --region ap-southeast-1 --log-group-name ${log_group} --log-stream-name-prefix migrate/migrate/${task_id} --start-time ${since} --filter-pattern '?totp_cleared ?totp_reset_failed' --query 'events[].message' --output text
有 totp_cleared 就是已清除。直接重跑是安全的（清除可以重复做）。"
}

main() {
  [ $# -eq 1 ] || die "用法：totp-reset.sh <邮箱>"
  require_cmd aws python3
  local hash task_definition task task_id="" code overrides since
  local repo_uri cluster subnets security_group execution_role log_group db_host db_secret
  hash="$(email_hash "$1")" || die "用法：totp-reset.sh <邮箱>"

  read_base
  task_definition="$(stack_output "$MIGRATE_STACK" TaskDefinitionArn)"
  overrides="$(printf '{"containerOverrides":[{"name":"migrate","command":["node","dist/totp-reset.js"],"environment":[{"name":"TOTP_RESET_EMAIL_SHA256","value":"%s"}]}]}' "$hash")"

  # 查日志的起点（毫秒），往前留一分钟的时钟偏差
  since="$((($(date +%s) - 60) * 1000))"
  log "运行清除两步验证的任务"
  task="$(aws_cli ecs run-task --cluster "$cluster" --task-definition "$task_definition" \
    --launch-type FARGATE --propagate-tags TASK_DEFINITION \
    --network-configuration "awsvpcConfiguration={subnets=[${subnets}],securityGroups=[${security_group}],assignPublicIp=ENABLED}" \
    --overrides "$overrides" \
    --query 'tasks[0].taskArn' --output text)" ||
    unsure "启动任务的请求失败，任务有没有启动不知道"
  # 起不来时 run-task 照样退出 0，只是没有任务
  case "$task" in
    None) die "任务没有启动，什么都没改" ;;
    "") unsure "启动任务没有返回结果" ;;
  esac
  task_id="${task##*/}"
  aws_cli ecs wait tasks-stopped --cluster "$cluster" --tasks "$task" ||
    unsure "等任务 ${task_id} 停止超时，它可能还在运行"
  code="$(aws_cli ecs describe-tasks --cluster "$cluster" --tasks "$task" \
    --query "tasks[0].containers[?name=='migrate'].exitCode | [0]" --output text)" ||
    unsure "查不到任务 ${task_id} 的结果"
  [ "$code" = 0 ] ||
    unsure "任务 ${task_id} 没有成功结束，退出码 ${code}。日志里 totp_reset_failed 的原因是 account_not_found 时，是邮箱没有账号，什么都没清"
  log "已清除（任务 ${task_id}）。现在只凭密码即可登录"
}

main "$@"
