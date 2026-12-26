#!/usr/bin/env bash
# shellcheck disable=SC2034  # 变量跨文件使用：本文件与 lib/auth.sh
# 把登录服务换回以前发布过的镜像。不构建、不跑迁移（迁移向前兼容，表结构不回退）。
# 用法：rollback-auth.sh <8 位提交号>
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"
# shellcheck source=lib/auth.sh
. "$(dirname "$0")/lib/auth.sh"

INFRA_DIR="$(cd "$(dirname "$0")" && pwd)"

main() {
  require_tag rollback-auth.sh "$@"
  require_cmd aws
  image_exists "$1" || die "版本 $1 的镜像不存在，没有做任何改动"
  local repo_uri cluster subnets security_group execution_role log_group db_host db_secret
  read_base
  deploy_app "$1"
}

main "$@"
