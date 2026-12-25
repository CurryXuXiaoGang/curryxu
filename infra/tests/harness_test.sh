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

begin_case "断言在不满足时会判失败"
# 子进程里跑一个必败用例，计数不影响外层
for probe in \
  'assert_exit 1 0' \
  'assert_contains abc x' \
  'assert_output_lacks abc b' \
  'assert_called nothing' \
  'run_cmd aws x; assert_not_called "aws x"' \
  'run_cmd aws a; run_cmd aws b; assert_line_order "aws b" "aws a"'; do
  inner="$({ begin_case probe; eval "$probe"; end_case; } 2>&1)"
  case "$inner" in
    *"失败 probe"*) ;;
    *) _fail "没有判失败：$probe" ;;
  esac
done
end_case

begin_case "assert_line_order 允许同一调用重复出现"
run_cmd aws a
run_cmd aws b
run_cmd aws a
assert_line_order 'aws a' 'aws b' 'aws a'
end_case
