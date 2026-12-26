#!/usr/bin/env bash
# 脚本测试套件：假命令，不访问真实 AWS。用法：bash infra/tests/run.sh [名称...]
# 带名称时只跑 <名称>_test.sh（开发时用）；提交前跑全部。
set -uo pipefail

TESTS_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=harness.sh
. "$TESTS_DIR/harness.sh"

# 测试文件中途 exit 时不能被当成通过
trap 'harness_on_exit' EXIT

test_files=()
if [ $# -eq 0 ]; then
  test_files=("$TESTS_DIR"/*_test.sh)
else
  for name in "$@"; do
    if [ -f "$TESTS_DIR/${name}_test.sh" ]; then
      test_files+=("$TESTS_DIR/${name}_test.sh")
    else
      _CASE_NAME="$name"
      _fail "没有测试文件 ${name}_test.sh"
    fi
  done
fi

for test_file in ${test_files[@]+"${test_files[@]}"}; do
  _CASE_NAME="${test_file##*/}"
  # source 遇到语法错误只返回非零，之后的用例悄悄消失
  if ! "$BASH" -n "$test_file"; then
    _fail "语法错误"
    continue
  fi
  # shellcheck disable=SC1090
  . "$test_file"
  close_open_case
done

harness_summary
