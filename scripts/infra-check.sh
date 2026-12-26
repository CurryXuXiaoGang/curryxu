#!/usr/bin/env bash
# curryxu.com 基础设施的离线检查：不需要 AWS 凭证。由 `make infra-check` 调用，并入 `make check`。
# cfn-lint、PyYAML 的版本与 scripts/deploy-check.sh 一致；jmespath 与 AWS CLI 内置的版本一致。
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

shopt -s nullglob
templates=(infra/cfn/*.yaml)
tests=(infra/tests/test_*.py)

if [ "${#templates[@]}" -gt 0 ]; then
  echo "--- cfn-lint ---"
  uvx cfn-lint==1.64.0 "${templates[@]}"
else
  echo "--- cfn-lint：没有模板，跳过 ---"
fi

if [ "${#tests[@]}" -gt 0 ]; then
  echo "--- 模板与工作流断言 ---"
  uv run --with pyyaml==6.0.5 --with jmespath==1.0.1 python -m unittest discover -s infra/tests -p 'test_*.py'
else
  echo "--- 模板与工作流断言：没有用例，跳过 ---"
fi

node_tests=(infra/tests/*.test.js)
if [ "${#node_tests[@]}" -gt 0 ]; then
  echo "--- node --test ---"
  node --test "${node_tests[@]}"
else
  echo "--- node --test：没有用例，跳过 ---"
fi

echo "--- infra/tests/run.sh ---"
bash infra/tests/run.sh

# 假命令没有 .sh 后缀，单独列出
scripts=(scripts/infra-check.sh infra/tests/fakes/*)
while IFS= read -r -d '' f; do
  case "$f" in
    infra/tests/fakes/*) ;;
    *) scripts+=("$f") ;;
  esac
done < <(find infra -name '*.sh' -print0)

echo "--- bash -n ---"
for f in "${scripts[@]}"; do bash -n "$f"; done

if command -v shellcheck >/dev/null 2>&1; then
  echo "--- shellcheck ---"
  shellcheck --shell=bash --severity=warning "${scripts[@]}"
else
  echo "--- shellcheck：未安装，跳过 ---"
fi

actionlint_cmd=""
if [ -x .superpowers/bin/actionlint ]; then
  actionlint_cmd=.superpowers/bin/actionlint
elif command -v actionlint >/dev/null 2>&1; then
  actionlint_cmd=actionlint
fi
if [ -n "$actionlint_cmd" ]; then
  echo "--- actionlint ---"
  "$actionlint_cmd"
else
  echo "--- actionlint：未安装，跳过 ---"
fi

# 需要 make build 产出的镜像；make check 里 build 排在前面
echo "--- 登录服务镜像的主机名覆盖 ---"
bash infra/tests/check-auth-listen.sh

echo "infra-check 通过"
