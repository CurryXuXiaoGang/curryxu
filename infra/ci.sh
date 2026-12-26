#!/usr/bin/env bash
# 部署 curryxu-com-ci（手动发布工作流用的角色）。owner 本机运行，须在 edge 栈之后；无参数，可重复运行。
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"

STACK=curryxu-com-ci
INFRA_DIR="$(cd "$(dirname "$0")" && pwd)"

main() {
  [ $# -eq 0 ] || die "不接受参数"
  require_cmd aws gh

  local provider ids owner_id repo_id cluster distribution bucket
  provider="$(aws_cli iam list-open-id-connect-providers \
    --query "OpenIDConnectProviderList[?ends_with(Arn, 'oidc-provider/token.actions.githubusercontent.com')].Arn | [0]" \
    --output text)" || die "查不到 OIDC 提供商"
  case "$provider" in
    "" | None) die "账号里没有 token.actions.githubusercontent.com 的 OIDC 提供商" ;;
  esac

  ids="$(with_timeout 60 gh api repos/CurryXuXiaoGang/curryxu --jq '"\(.owner.id) \(.id)"')" ||
    die "gh api 取仓库的数字 ID 失败；先确认 gh 已登录"
  [[ $ids =~ ^[0-9]+\ [0-9]+$ ]] || die "读不出账号与仓库的数字 ID：${ids}"
  owner_id="${ids%% *}"
  repo_id="${ids##* }"

  cluster="$(stack_output curryxu-com-base ClusterName)"
  distribution="$(stack_output curryxu-com-edge DistributionId)"
  bucket="$(stack_output curryxu-com-edge WebBucketName)"

  prepare_stack "$STACK"
  log "部署栈 ${STACK}"
  cfn_deploy "$STACK" "$INFRA_DIR/cfn/ci.yaml" \
    "OidcProviderArn=${provider}" \
    "GitHubOwnerId=${owner_id}" \
    "GitHubRepositoryId=${repo_id}" \
    "ClusterName=${cluster}" \
    "DistributionId=${distribution}" \
    "WebBucketName=${bucket}" || die "部署失败，原因见 describe-stack-events"

  local role
  role="$(stack_output "$STACK" RoleArn)"
  log "栈 ${STACK} 部署完成。仓库 secret AWS_ROLE_ARN 的值："
  printf '%s\n' "$role"
}

main "$@"
