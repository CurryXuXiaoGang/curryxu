# shellcheck shell=bash
# 假命令与断言是后面所有脚本测试的地基，这里证明它们会如实失败。

begin_case "假命令排在真命令之前且 AWS 凭证是假的"
for c in aws curl docker pnpm gh git; do
  [ "$(command -v "$c")" = "$TESTS_DIR/fakes/$c" ] || _fail "$c 不是假命令"
done
[ -z "${AWS_PROFILE:-}" ] || _fail "AWS_PROFILE 未清除"
[ "$AWS_ACCESS_KEY_ID" = testing ] || _fail "AWS_ACCESS_KEY_ID 不是假值"
[ "$AWS_CONFIG_FILE$AWS_SHARED_CREDENTIALS_FILE" = /dev/null/dev/null ] || _fail "仍会读本机 AWS 配置"
[ "$AWS_EC2_METADATA_DISABLED" = true ] || _fail "元数据服务未禁用"
end_case

begin_case "没有响应时退出 99"
for c in aws curl docker pnpm gh git; do
  run_cmd "$c" something
  assert_exit "$RC" 99
  assert_called "$c something"
  expect_unmatched "$c something"
done
end_case

begin_case "后定义的匹配响应优先，按栈名区分且不按前缀误配"
set_resp 'aws cloudformation describe-stacks' 'any'
set_resp 'aws cloudformation describe-stacks --stack-name base' 'BASE'
run_cmd aws cloudformation describe-stacks --stack-name base --output text
assert_contains "$OUT" 'BASE'
run_cmd aws cloudformation describe-stacks --stack-name base-x
assert_contains "$OUT" 'any'
set_resp 'aws cloudformation describe-stacks*RepoUri*' 'URI'
run_cmd aws cloudformation describe-stacks --stack-name base --query "Outputs[?OutputKey=='RepoUri']"
assert_contains "$OUT" 'URI'
end_case

begin_case "同一键的响应按顺序返回，最后一个保持"
set_resp 'aws ecs describe-services' 'one'
add_resp 'aws ecs describe-services' 'two' 3
for expected in "0 one" "3 two" "3 two"; do
  run_cmd aws ecs describe-services
  [ "$RC $OUT" = "$expected" ] || _fail "期望 '$expected'，实际 '$RC $OUT'"
done
set_resp 'aws ecs describe-services' 'reset'
run_cmd aws ecs describe-services
[ "$RC $OUT" = "0 reset" ] || _fail "set_resp 应清掉旧序列，实际 '$RC $OUT'"
end_case

begin_case "多行参数记成一行，file 参数的内容另存且不进日志"
set_resp 'aws secretsmanager put-secret-value' ''
printf 'topsecret' >"$CASE_DIR/in.json"
run_cmd aws secretsmanager put-secret-value --note $'a\nb' --secret-string "file://$CASE_DIR/in.json"
assert_called '--note a b'
assert_not_called 'topsecret'
[ "$(cat "$CASE_DIR"/files/1-in.json)" = topsecret ] || _fail "file:// 内容未保存"
end_case

# 把框架复制一份，跑给定内容的测试文件；结果看整套的退出码（即 harness_summary）
probe() {
  local d="$CASE_DIR/probe/tests"
  rm -rf "$CASE_DIR/probe"
  mkdir -p "$d"
  cp -R "$TESTS_DIR/run.sh" "$TESTS_DIR/harness.sh" "$TESTS_DIR/fakes" "$d/"
  # 先放一个通过的用例，免得「一个都没过」掩盖漏判
  printf 'begin_case ok\nend_case\n%s\n' "$1" >"$d/p_test.sh"
  run_cmd bash "$d/run.sh"
}

probe_fails() {
  probe "$1"
  [ "$RC" -ne 0 ] || _fail "假绿：$1"
}

probe_passes() {
  probe "$1"
  [ "$RC" -eq 0 ] || _fail "不该失败：$1；输出：$OUT"
}

begin_case "断言在不满足时整套失败"
probe_passes 'begin_case p; assert_exit 0 0; end_case'
for code in \
  'assert_exit 1 0' \
  'assert_contains abc x' \
  'assert_output_lacks abc b' \
  'assert_called nothing' \
  'run_cmd git x; expect_unmatched "git x"; assert_not_called "git x"' \
  'run_cmd true; assert_line_order nothing'; do
  probe_fails "begin_case p; $code; end_case"
done
end_case

begin_case "没有 end_case 的用例算失败"
probe_fails $'begin_case a; assert_exit 1 0\nbegin_case b; end_case'
probe_fails 'begin_case a; assert_exit 1 0'
probe_fails 'begin_case a'
probe_fails $'begin_case a\nreturn 0\nend_case'
probe_fails 'end_case'
end_case

begin_case "子进程与管道里的断言失败不丢"
probe_fails 'begin_case p; (assert_exit 1 0); end_case'
probe_fails 'begin_case p; echo x | assert_contains abc z; end_case'
probe_fails 'begin_case p; v="$(assert_called nothing)"; end_case'
probe_fails 'assert_exit 1 0'
end_case

begin_case "拼错的断言或助手让用例失败，被测脚本的 127 不算"
probe_fails 'begin_case p; asert_called x; end_case'
probe_fails 'begin_case p; (asert_called x); end_case'
probe_fails 'begin_case p; (asert_called x; true); end_case'
probe_fails 'begin_case p; v="$(asert_called x; true)"; end_case'
probe_fails 'begin_case p; if asert_called x; then :; fi; end_case'
probe_fails 'begin_case p; asert_called x || true; end_case'
probe_fails '(asert_called x; true)'
probe_fails $'h() { no_such_helper; true; }\nbegin_case p; h; end_case'
probe_fails 'begin_case p; /dev/null; true; end_case'
probe_fails 'no_such_helper'
probe_passes 'begin_case p; run_cmd no-such-cmd; assert_exit "$RC" 127; run_cmd bash -c "no-such-cmd; true"; assert_exit "$RC" 0; end_case'
end_case

begin_case "测试文件语法错误让整套失败"
probe_fails 'if then'
probe_fails $'begin_case p; end_case\nfoo() {'
end_case

begin_case "空模式或缺参数的断言判失败"
for code in \
  'assert_contains abc ""' 'assert_contains abc' 'assert_contains' \
  'assert_output_lacks abc ""' 'assert_output_lacks abc' 'assert_output_lacks' \
  'assert_called ""' 'assert_called' \
  'assert_not_called ""' 'assert_not_called' \
  'run_cmd true; assert_line_order' 'assert_line_order ""' \
  'assert_exit' 'assert_exit 0'; do
  probe_fails "begin_case p; $code; end_case"
done
end_case

begin_case "未匹配的假调用让用例失败，除非用例声明在预期内"
probe_fails 'begin_case p; run_cmd aws s3 ls; end_case'
probe_fails 'begin_case p; run_cmd aws s3 ls; expect_unmatched "aws ec2"; end_case'
probe_fails 'begin_case p; expect_unmatched "aws s3 ls"; end_case'
probe_passes 'begin_case p; run_cmd aws s3 ls; expect_unmatched "aws s3 ls"; end_case'
end_case

begin_case "本机的 GitHub 配置和分服务端点不传给被测脚本"
saved_gh="$GH_CONFIG_DIR"
export AWS_ENDPOINT_URL_STS=http://example.invalid GH_ENTERPRISE_TOKEN=x GH_CONFIG_DIR=/nonexistent/real
probe_passes 'begin_case p
[ -z "${AWS_ENDPOINT_URL_STS:-}${GH_ENTERPRISE_TOKEN:-}" ] || _fail leaked
[ "$GH_CONFIG_DIR" != /nonexistent/real ] && [ -z "$(ls -A "$GH_CONFIG_DIR" 2>/dev/null)" ] || _fail gh
end_case'
unset AWS_ENDPOINT_URL_STS GH_ENTERPRISE_TOKEN
export GH_CONFIG_DIR="$saved_gh"
end_case

begin_case "assert_line_order 允许同一调用重复出现"
set_resp 'aws' ''
run_cmd aws a
run_cmd aws b
run_cmd aws a
assert_line_order 'aws a' 'aws b' 'aws a'
end_case

begin_case "键和响应内容原样读出：空内容、末尾与中间的换行、首尾空格"
set_resp 'aws empty' ''
set_resp 'aws lines' $'  a\n\nb  \n\n'
set_resp $'aws trailing\n' 'T'
run_cmd bash -c 'aws empty | wc -c'
[ "${OUT//[[:space:]]/}" = 0 ] || _fail "空响应应无输出：$OUT"
run_cmd bash -c 'aws lines; printf "|"'
[ "$OUT" = $'  a\n\nb  \n\n|' ] || _fail "内容被改动：$OUT"
run_cmd aws trailing
assert_contains "$OUT" T
# 末尾换行不同的键视作同一个键（与 $(cat) 读法一致）
set_resp 'aws trailing' 'U'
run_cmd aws trailing
[ "$OUT" = U ] || _fail "set_resp 没覆盖：$OUT"
end_case

begin_case "fixture 只建一次，各用例拿到独立副本"
probe_passes '_build() { echo . >>"$_RUN_DIR/built"; set_resp "aws a" 1; add_resp "aws a" 2; }
begin_case p; fixture f _build; run_cmd aws a; set_resp "aws b" x; run_cmd aws a; end_case
begin_case q; fixture f _build; run_cmd aws a; assert_contains "$OUT" 1
run_cmd aws b; assert_exit "$RC" 99; expect_unmatched "aws b"
set_resp "aws c" y; run_cmd aws c; assert_contains "$OUT" y
[ "$(wc -l <"$_RUN_DIR/built")" -eq 1 ] || _fail rebuilt
end_case'
probe_fails 'begin_case p; set_resp "aws a" 1; fixture f true; end_case'
end_case

begin_case "run.sh 可按文件过滤，名称写错时失败"
probe 'begin_case p; end_case'
run_cmd bash "$CASE_DIR/probe/tests/run.sh" p
assert_exit "$RC" 0
assert_contains "$OUT" '通过 2，失败 0'
run_cmd bash "$CASE_DIR/probe/tests/run.sh" p nosuch
assert_exit "$RC" 1
assert_contains "$OUT" 'nosuch_test.sh'
end_case
