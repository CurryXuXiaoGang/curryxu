# shellcheck shell=bash
# 由 run.sh source。

CI_SH="$INFRA_DIR/ci.sh"
CHECK_VERSION="$INFRA_DIR/check-version.sh"
_SHA=0a1b2c3d4e5f60718293a4b5c6d7e8f901234567

_git_on() {
  set_resp 'git *symbolic-ref' "$1"
  set_resp 'git *rev-parse' "$_SHA"
  set_resp 'git *ls-remote origin refs/heads/main' "$_SHA"$'\trefs/heads/main'
}

begin_case "main 上当前提交号通过"
_git_on refs/heads/main
run_cmd bash "$CHECK_VERSION" 0a1b2c3d
assert_exit "$RC" 0
end_case

begin_case "其他分支或提交号不符：功能分支"
_git_on refs/heads/feature/x
run_cmd bash "$CHECK_VERSION" 0a1b2c3d
assert_exit "$RC" 1
assert_contains "$OUT" "main"
end_case

begin_case "其他分支或提交号不符：不是分支（标签或游离提交）"
set_resp 'git *symbolic-ref' '' 1
run_cmd bash "$CHECK_VERSION" 0a1b2c3d
assert_exit "$RC" 1
end_case

begin_case "其他分支或提交号不符：版本不是 HEAD"
_git_on refs/heads/main
run_cmd bash "$CHECK_VERSION" ffffffff
assert_exit "$RC" 1
assert_contains "$OUT" "0a1b2c3d"
end_case

begin_case "版本为空或不是 8 位提交号"
for _v in "" 0a1b2c3 0a1b2c3d4 HEAD; do
  run_cmd bash "$CHECK_VERSION" "$_v"
  assert_exit "$RC" 1
done
assert_not_called 'git '
end_case

# 重跑旧的发布任务时检出的是旧提交，本地 HEAD 看不出 main 已经前进
begin_case "远端 main 已经前进时拒绝"
_git_on refs/heads/main
set_resp 'git *ls-remote' $'ffffffffffffffffffffffffffffffffffffffff\trefs/heads/main'
run_cmd bash "$CHECK_VERSION" 0a1b2c3d
assert_exit "$RC" 1
assert_contains "$OUT" "ffffffff"
end_case

begin_case "读不到远端 main 时拒绝"
_git_on refs/heads/main
set_resp 'git *ls-remote' 'fatal: unable to access' 128
run_cmd bash "$CHECK_VERSION" 0a1b2c3d
assert_exit "$RC" 1
assert_contains "$OUT" "远端"
set_resp 'git *ls-remote' ''
run_cmd bash "$CHECK_VERSION" 0a1b2c3d
assert_exit "$RC" 1
end_case

_ci_output() {
  set_resp "aws cloudformation describe-stacks --stack-name $1*OutputKey==*'$2'*" "$3"
}

_ci_responses() {
  set_resp 'gh api repos/CurryXuXiaoGang/curryxu' '111 222'
  set_resp 'aws iam list-open-id-connect-providers' \
    'arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com'
  _ci_output curryxu-com-base ClusterName mysecretary
  _ci_output curryxu-com-edge DistributionId E111
  _ci_output curryxu-com-edge WebBucketName curryxu-com-web-123456789012-ap-southeast-1
  _ci_output curryxu-com-ci RoleArn arn:aws:iam::123456789012:role/curryxu-com-ci
  set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-ci*StackStatus*' CREATE_COMPLETE
  set_resp 'aws cloudformation deploy' ''
}

begin_case "部署 ci 栈传全部参数"
_ci_responses
run_cmd bash "$CI_SH"
assert_exit "$RC" 0
_deploy="$(grep -F 'cloudformation deploy' "$FAKE_LOG")"
assert_contains "$_deploy" "--stack-name curryxu-com-ci "
for _p in OidcProviderArn=arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com \
  GitHubOwnerId=111 GitHubRepositoryId=222 ClusterName=mysecretary DistributionId=E111 \
  WebBucketName=curryxu-com-web-123456789012-ap-southeast-1; do
  assert_contains "$_deploy " " $_p "
done
# 模板里每个参数都要传：没传的沿用旧值
_in_params=0
while IFS= read -r _line; do
  case "$_line" in
    Parameters:) _in_params=1 ;;
    [A-Z]*) _in_params=0 ;;
    "  "[A-Z]*:)
      [ "$_in_params" -eq 0 ] || {
        _line="${_line#  }"
        assert_contains "$_deploy" " ${_line%:}="
      }
      ;;
  esac
done <"$INFRA_DIR/cfn/ci.yaml"
assert_contains "$OUT" "arn:aws:iam::123456789012:role/curryxu-com-ci"
end_case

begin_case "取不到数字 ID 就停下"
_ci_responses
set_resp 'gh api' 'null null'
run_cmd bash "$CI_SH"
assert_exit "$RC" 1
assert_not_called 'cloudformation deploy'
end_case

begin_case "账号里没有 OIDC 提供商就停下"
_ci_responses
set_resp 'aws iam list-open-id-connect-providers' None
run_cmd bash "$CI_SH"
assert_exit "$RC" 1
assert_not_called 'cloudformation deploy'
end_case
