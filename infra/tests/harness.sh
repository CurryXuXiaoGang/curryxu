# shellcheck shell=bash
# shellcheck disable=SC2034  # 变量由 *_test.sh 使用
# 由 run.sh source。兼容 macOS 的 bash 3.2 与 BSD 工具。
#
# 假命令（fakes/：aws curl docker pnpm gh git）
#   每次调用记一行到 $FAKE_LOG：命令名加全部参数，空格连接，参数里的换行换成空格。
#   参数里的 file://路径 内容另存为 $CASE_DIR/files/<日志行号>-<文件名>（不进日志）。
#   没有匹配的响应时退出 99。
#
# 响应的键（set_resp / add_resp）
#   键是 shell 通配模式，对整行调用从头匹配，键后面必须是空格或行尾，后面的内容不限。
#     'aws cloudformation describe-stacks'                          任意栈
#     'aws cloudformation describe-stacks --stack-name curryxu-com-base'  只这个栈（不会配到 -base-x）
#     'aws cloudformation describe-stacks*OutputKey==*RepositoryUri*'    按 --query 区分
#     'curl *https://blog.curryxu.com/healthz'                      选项顺序不限时用 * 开头匹配 URL
#   * ? [ ] 是通配符；要匹配字面的 [ 写成 \[。
#   多个键都匹配时，最后定义的胜出：先写通用的，再写具体的或要覆盖的。
#   同一个键：set_resp 重置为一个响应，add_resp 追加；按调用次序返回，用完后一直返回最后一个。
#   内容写到 stdout；退出码非 0 时写到 stderr（同真实 CLI 的报错）。多行内容用 $'a\nb'。
#
# 用例
#   begin_case 名称 … end_case。每个用例有独立的日志、响应和空的 $TMPDIR。
#   macOS 的无参 mktemp 不看 TMPDIR，被测脚本要写 mktemp -d "${TMPDIR:-/tmp}/x.XXXXXX"。
#   run_cmd 命令…：在子进程运行，退出码放 $RC，stdout 加 stderr 放 $OUT。喂输入用 run_cmd … <<<"值"。
#
# 断言（匹配都是固定子串，不是正则）
#   assert_exit 实际 期望；assert_contains / assert_output_lacks 文本 子串；
#   assert_called / assert_not_called 子串（查日志行）；
#   assert_line_order 子串…（日志里依次出现，可重复）；_fail 原因。

INFRA_DIR="$(cd "$TESTS_DIR/.." && pwd)"
REPO_ROOT="$(cd "$INFRA_DIR/.." && pwd)"

# 真实 AWS 必须不可达，即使 PATH 被改也一样
unset AWS_PROFILE AWS_DEFAULT_PROFILE AWS_SESSION_TOKEN AWS_SECURITY_TOKEN AWS_ROLE_ARN \
  AWS_WEB_IDENTITY_TOKEN_FILE AWS_CONTAINER_CREDENTIALS_RELATIVE_URI \
  AWS_CONTAINER_CREDENTIALS_FULL_URI GH_TOKEN GITHUB_TOKEN
export AWS_ACCESS_KEY_ID=testing AWS_SECRET_ACCESS_KEY=testing
export AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null
export AWS_EC2_METADATA_DISABLED=true AWS_ENDPOINT_URL=http://127.0.0.1:9
export PATH="$TESTS_DIR/fakes:$PATH"
# 意外的交互提示读到 EOF，而不是挂住
exec </dev/null

_PASS=0
_FAIL=0
_CASE_NAME=""
_CASE_FAILED=0
_DONE=0
_REAL_TMPDIR="${TMPDIR:-/tmp}"
CASE_DIR=""

begin_case() {
  _CASE_NAME="$1"
  _CASE_FAILED=0
  CASE_DIR="$(mktemp -d "${_REAL_TMPDIR%/}/infra-test.XXXXXX")" || exit 1
  export FAKE_LOG="$CASE_DIR/calls.log"
  export FAKE_RESPONSES="$CASE_DIR/responses"
  export FAKE_FILES="$CASE_DIR/files"
  export TMPDIR="$CASE_DIR/tmp"
  mkdir -p "$FAKE_RESPONSES" "$FAKE_FILES" "$TMPDIR"
  : >"$FAKE_LOG"
  _RULES=0
}

end_case() {
  if [ "$_CASE_FAILED" -eq 0 ]; then
    _PASS=$((_PASS + 1))
    printf '通过 %s\n' "$_CASE_NAME"
  else
    _FAIL=$((_FAIL + 1))
  fi
  rm -rf "$CASE_DIR"
  CASE_DIR=""
  export TMPDIR="$_REAL_TMPDIR"
}

_fail() {
  _CASE_FAILED=1
  printf '失败 %s：%s\n' "$_CASE_NAME" "$1" >&2
  # 排查用：这次用例实际发生的调用
  sed 's/^/    | /' "$FAKE_LOG" >&2
}

run_cmd() {
  RC=0
  OUT="$("$@" 2>&1)" || RC=$?
}

# ---------------------------------------------------------------- 响应

_rule_dir() {
  local d
  for d in "$FAKE_RESPONSES"/*/; do
    if [ -f "${d}key" ] && [ "$(cat "${d}key")" = "$1" ]; then
      printf '%s\n' "${d%/}"
      return 0
    fi
  done
  return 1
}

add_resp() {
  local dir n=1
  if ! dir="$(_rule_dir "$1")"; then
    _RULES=$((_RULES + 1))
    # 补零让通配展开的顺序就是定义顺序
    dir="$FAKE_RESPONSES/$(printf '%04d' "$_RULES")"
    mkdir -p "$dir"
    printf '%s' "$1" >"$dir/key"
  fi
  while [ -f "$dir/$n" ]; do n=$((n + 1)); done
  printf '%s' "$2" >"$dir/$n"
  printf '%s' "${3:-0}" >"$dir/$n.rc"
}

set_resp() {
  local dir
  if dir="$(_rule_dir "$1")"; then rm -rf "$dir"; fi
  add_resp "$@"
}

# ---------------------------------------------------------------- 断言

assert_exit() {
  [ "$1" -eq "$2" ] || _fail "期望退出码 $2，实际 $1；输出：${OUT:-}"
}

assert_contains() {
  case "$1" in
    *"$2"*) ;;
    *) _fail "输出缺少 '$2'；输出：$1" ;;
  esac
}

assert_output_lacks() {
  case "$1" in
    *"$2"*) _fail "输出含有 '$2'" ;;
  esac
}

assert_called() {
  grep -qF -- "$1" "$FAKE_LOG" || _fail "没有调用 '$1'"
}

assert_not_called() {
  if grep -qF -- "$1" "$FAKE_LOG"; then _fail "不该调用 '$1'"; fi
}

assert_line_order() {
  local prev=0 line pattern
  for pattern in "$@"; do
    # 经环境变量传给 awk：-v 会解释反斜杠
    line="$(P="$pattern" awk -v prev="$prev" 'NR > prev && index($0, ENVIRON["P"]) { print NR; exit }' "$FAKE_LOG")"
    if [ -z "$line" ]; then
      _fail "日志第 ${prev} 行之后没有 '${pattern}'"
      return 0
    fi
    prev="$line"
  done
}

# ---------------------------------------------------------------- 汇总

harness_on_exit() {
  local rc=$?
  if [ "$_DONE" -ne 1 ]; then
    printf '测试套件中途退出（用例：%s，退出码 %s）\n' "$_CASE_NAME" "$rc" >&2
    exit 1
  fi
}

harness_summary() {
  _DONE=1
  printf '脚本测试：通过 %s，失败 %s\n' "$_PASS" "$_FAIL"
  [ "$_FAIL" -eq 0 ] && [ "$_PASS" -gt 0 ]
}
