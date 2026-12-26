# shellcheck shell=bash
# shellcheck disable=SC2034  # 变量由 *_test.sh 使用
# 由 run.sh source。兼容 macOS 的 bash 3.2 与 BSD 工具。
#
# 假命令（fakes/：aws curl docker pnpm gh git）
#   每次调用记一行到 $FAKE_LOG：命令名加全部参数，空格连接，参数里的换行换成空格。
#   参数里的 file://路径 内容另存为 $CASE_DIR/files/<日志行号>-<文件名>（不进日志）。
#   没有匹配的响应时退出 99，且用例判失败；故意如此时用 expect_unmatched 子串 声明
#   （子串对不上任何未匹配调用也判失败）。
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
#   fixture 名称 函数：整套只调一次该函数（里面只放 set_resp / add_resp），之后的用例复制结果；
#     须在用例里任何 set_resp 之前调用。
#   内容写到 stdout；退出码非 0 时写到 stderr（同真实 CLI 的报错）。多行内容用 $'a\nb'。
#   set_stderr 键 文本：给已定义的键另加 stderr 输出（模拟成功调用带告警）。
#
# 用例
#   begin_case 名称 … end_case。每个用例有独立的日志、响应和空的 $TMPDIR。缺 end_case 判失败。
#   测试代码里拼错的命令让用例失败（别把测试代码的 stderr 丢掉）；run_cmd 里的命令不受此限。
#   macOS 的无参 mktemp 不看 TMPDIR，被测脚本要写 mktemp -d "${TMPDIR:-/tmp}/x.XXXXXX"。
#   run_cmd 命令…：在子进程运行，退出码放 $RC，stdout 加 stderr 放 $OUT。喂输入用 run_cmd … <<<"值"。
#
# 断言（匹配都是固定子串，不是正则；子串为空或缺参数判失败；子 shell 里的失败也算数）
#   assert_exit 实际 期望；assert_contains / assert_output_lacks 文本 子串；
#   assert_called / assert_not_called 子串（查日志行）；
#   assert_line_order 子串…（日志里依次出现，可重复）；_fail 原因。

INFRA_DIR="$(cd "$TESTS_DIR/.." && pwd)"
REPO_ROOT="$(cd "$INFRA_DIR/.." && pwd)"

# 真实 AWS 必须不可达，即使 PATH 被改也一样
unset AWS_PROFILE AWS_DEFAULT_PROFILE AWS_SESSION_TOKEN AWS_SECURITY_TOKEN AWS_ROLE_ARN \
  AWS_WEB_IDENTITY_TOKEN_FILE AWS_CONTAINER_CREDENTIALS_RELATIVE_URI \
  AWS_CONTAINER_CREDENTIALS_FULL_URI GH_TOKEN GITHUB_TOKEN GH_ENTERPRISE_TOKEN GITHUB_ENTERPRISE_TOKEN
# 分服务的端点变量优先于 AWS_ENDPOINT_URL，留着会绕过下面的死端点
for _var in ${!AWS_ENDPOINT_URL_@}; do unset "$_var"; done
export AWS_ACCESS_KEY_ID=testing AWS_SECRET_ACCESS_KEY=testing
export AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null
export AWS_EC2_METADATA_DISABLED=true AWS_ENDPOINT_URL=http://127.0.0.1:9
export PATH="$TESTS_DIR/fakes:$PATH"
# 意外的交互提示读到 EOF，而不是挂住
exec </dev/null

_PASS=0
_FAIL=0
_CASE_NAME=""
_DONE=0
_REAL_TMPDIR="${TMPDIR:-/tmp}"
CASE_DIR=""
# 失败记在文件里，子 shell 和管道里的断言才带得回来；用例之外的失败记在这里
_RUN_DIR="$(mktemp -d "${_REAL_TMPDIR%/}/infra-run.XXXXXX")" || exit 1
export GH_CONFIG_DIR="$_RUN_DIR/gh"
mkdir "$GH_CONFIG_DIR"

# bash 3.2 没有 command_not_found_handle，ERR 陷阱又管不到 if、&&、|| 和部分子 shell，
# 所以另把测试代码的 stderr 存下来找 bash 的报错；陷阱兜住报错文字不同或 stderr 被丢掉的情况
exec 3>&2 2>>"$_RUN_DIR/stderr"

_flush_stderr() {
  exec 2>&3
  [ -s "$1" ] || return 0
  cat "$1" >&2
  if grep -q ': line [0-9]*: .*: command not found$' "$1"; then
    _fail "测试代码里有找不到的命令（见上面的 command not found）"
  fi
  : >"$1"
}

_on_err() {
  case "$1" in
    126 | 127) _fail "命令找不到或不可执行（退出码 $1）" ;;
  esac
}
set -E
trap '_on_err $?' ERR

begin_case() {
  close_open_case
  _CASE_NAME="$1"
  CASE_DIR="$(mktemp -d "${_REAL_TMPDIR%/}/infra-test.XXXXXX")" || exit 1
  export FAKE_LOG="$CASE_DIR/calls.log"
  export FAKE_RESPONSES="$CASE_DIR/responses"
  export FAKE_FILES="$CASE_DIR/files"
  export TMPDIR="$CASE_DIR/tmp"
  mkdir -p "$FAKE_RESPONSES" "$FAKE_FILES" "$TMPDIR"
  : >"$FAKE_LOG"
  _RULES=0
  _flush_stderr "$_RUN_DIR/stderr"
  exec 2>>"$CASE_DIR/stderr"
}

close_open_case() {
  [ -n "$CASE_DIR" ] || return 0
  _fail "用例没有 end_case"
  end_case
}

expect_unmatched() {
  if [ $# -ne 1 ] || [ -z "$1" ]; then
    _fail "expect_unmatched 需要一个非空子串"
    return 0
  fi
  printf '%s\n' "$1" >>"$CASE_DIR/expected"
}

# 断言和清点尽量只用内建命令：有的机器上每启动一个进程要 0.1 秒以上
# 整个文件读到 $_DATA，保留全部换行
_slurp() {
  _DATA=""
  IFS= read -r -d '' _DATA <"$1" || :
}

# 某一行含固定子串
_file_has() {
  local line
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in *"$2"*) return 0 ;; esac
  done <"$1"
  return 1
}

_check_unmatched() {
  local line want ok
  [ -s "$CASE_DIR/unmatched" ] || [ -s "$CASE_DIR/expected" ] || return 0
  touch "$CASE_DIR/unmatched" "$CASE_DIR/expected"
  while IFS= read -r line; do
    ok=0
    while IFS= read -r want; do
      case "$line" in *"$want"*) ok=1 ;; esac
    done <"$CASE_DIR/expected"
    [ "$ok" -eq 1 ] || _fail "有未匹配的假调用：$line"
  done <"$CASE_DIR/unmatched"
  while IFS= read -r want; do
    _file_has "$CASE_DIR/unmatched" "$want" || _fail "声明了未匹配调用但没有发生：$want"
  done <"$CASE_DIR/expected"
}

end_case() {
  if [ -z "$CASE_DIR" ]; then
    _fail "end_case 没有对应的 begin_case"
    return 0
  fi
  _check_unmatched
  _flush_stderr "$CASE_DIR/stderr"
  if [ ! -f "$CASE_DIR/failed" ]; then
    _PASS=$((_PASS + 1))
    printf '通过 %s\n' "$_CASE_NAME"
  else
    _FAIL=$((_FAIL + 1))
  fi
  rm -rf "$CASE_DIR"
  CASE_DIR=""
  _CASE_NAME="（用例之外）"
  exec 2>>"$_RUN_DIR/stderr"
  export TMPDIR="$_REAL_TMPDIR"
}

_fail() {
  : >"${CASE_DIR:-$_RUN_DIR}/failed"
  printf '失败 %s：%s\n' "$_CASE_NAME" "$1" >&2
  # 排查用：这次用例实际发生的调用
  [ -z "$CASE_DIR" ] || sed 's/^/    | /' "$FAKE_LOG" >&2
}

run_cmd() {
  RC=0
  # 被测命令自己的 127 不是测试写错了
  OUT="$(trap - ERR; "$@" 2>&1)" || RC=$?
}

# ---------------------------------------------------------------- 响应

# 结果放 $_DIR，不经 $(...)：每个响应都要查一遍已有的键
_rule_dir() {
  local d
  for d in "$FAKE_RESPONSES"/*/; do
    [ -f "${d}key" ] || continue
    _slurp "${d}key"
    while [[ $_DATA == *$'\n' ]]; do _DATA="${_DATA%$'\n'}"; done
    if [ "$_DATA" = "$1" ]; then
      _DIR="${d%/}"
      return 0
    fi
  done
  return 1
}

add_resp() {
  local n=1 num
  if ! _rule_dir "$1"; then
    _RULES=$((_RULES + 1))
    # 补零让通配展开的顺序就是定义顺序
    printf -v num '%04d' "$_RULES"
    _DIR="$FAKE_RESPONSES/$num"
    mkdir "$_DIR"
    printf '%s' "$1" >"$_DIR/key"
  fi
  while [ -f "$_DIR/$n" ]; do n=$((n + 1)); done
  printf '%s' "$2" >"$_DIR/$n"
  printf '%s' "${3:-0}" >"$_DIR/$n.rc"
}

set_stderr() {
  if ! _rule_dir "$1"; then
    _fail "set_stderr：还没有定义键 '$1'"
    return 0
  fi
  printf '%s\n' "$2" >"$_DIR/stderr"
}

set_resp() {
  if _rule_dir "$1"; then rm -rf "$_DIR"; fi
  add_resp "$@"
}

# 同一组响应只建一次，之后整个目录复制；每个用例拿到自己的副本
fixture() {
  local dir="$_RUN_DIR/fixture-$1"
  if [ "$_RULES" -ne 0 ]; then
    _fail "fixture 要在用例里任何 set_resp 之前调用"
    return 0
  fi
  if [ -d "$dir" ]; then
    cp -R "$dir/." "$FAKE_RESPONSES"
    _slurp "$dir.rules"
    _RULES="$_DATA"
  else
    "$2"
    cp -R "$FAKE_RESPONSES" "$dir"
    printf '%s' "$_RULES" >"$dir.rules"
  fi
}

# ---------------------------------------------------------------- 断言

# 空子串什么都能匹配，多半是变量没取到值
_need() {
  local name="$1" count="$2" arg
  echo >>"$_RUN_DIR/asserts"
  shift 2
  if [ $# -ne "$count" ]; then
    _fail "$name 需要 $count 个参数，实际 $#"
    return 1
  fi
  arg="${!count}"
  if [ -z "$arg" ]; then
    _fail "$name 的最后一个参数为空"
    return 1
  fi
}

assert_exit() {
  _need assert_exit 2 "$@" || return 0
  [ "$1" -eq "$2" ] || _fail "期望退出码 $2，实际 $1；输出：${OUT:-}"
}

assert_contains() {
  _need assert_contains 2 "$@" || return 0
  case "$1" in
    *"$2"*) ;;
    *) _fail "输出缺少 '$2'；输出：$1" ;;
  esac
}

assert_output_lacks() {
  _need assert_output_lacks 2 "$@" || return 0
  case "$1" in
    *"$2"*) _fail "输出含有 '$2'" ;;
  esac
}

assert_called() {
  _need assert_called 1 "$@" || return 0
  _file_has "$FAKE_LOG" "$1" || _fail "没有调用 '$1'"
}

assert_not_called() {
  _need assert_not_called 1 "$@" || return 0
  if _file_has "$FAKE_LOG" "$1"; then _fail "不该调用 '$1'"; fi
}

assert_line_order() {
  local prev=0 line pattern n text found
  [ $# -gt 0 ] || _fail "assert_line_order 没有参数"
  for pattern in "$@"; do
    _need assert_line_order 1 "$pattern" || return 0
    n=0 found=""
    while IFS= read -r text || [ -n "$text" ]; do
      n=$((n + 1))
      [ "$n" -gt "$prev" ] || continue
      case "$text" in
        *"$pattern"*)
          found="$n"
          break
          ;;
      esac
    done <"$FAKE_LOG"
    line="$found"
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
  # 中途退出时，报错还压在文件里
  exec 2>&3
  [ -z "$CASE_DIR" ] || cat "$CASE_DIR/stderr" >&2
  cat "$_RUN_DIR/stderr" >&2 2>/dev/null
  rm -rf "$_RUN_DIR"
  if [ "$_DONE" -ne 1 ]; then
    printf '测试套件中途退出（用例：%s，退出码 %s）\n' "$_CASE_NAME" "$rc" >&2
    exit 1
  fi
}

harness_summary() {
  close_open_case
  _flush_stderr "$_RUN_DIR/stderr"
  _DONE=1
  [ ! -f "$_RUN_DIR/failed" ] || _FAIL=$((_FAIL + 1))
  local asserts=0 _line
  if [ -f "$_RUN_DIR/asserts" ]; then
    while IFS= read -r _line; do asserts=$((asserts + 1)); done <"$_RUN_DIR/asserts"
  fi
  printf '脚本测试：通过 %s，失败 %s，断言 %s\n' "$_PASS" "$_FAIL" "$asserts"
  [ "$_FAIL" -eq 0 ] && [ "$_PASS" -gt 0 ]
}
