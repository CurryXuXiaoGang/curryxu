# shellcheck shell=bash
# 所有假命令共用的实现，由同目录的包装脚本 source；键与响应的规则见 ../harness.sh 开头。
# 这里几乎只用内建命令：有的机器上每启动一个进程要 0.1 秒以上，而每次假调用都走这里。
set -euo pipefail

name="$1"
shift
: "${FAKE_LOG:?}" "${FAKE_RESPONSES:?}" "${FAKE_FILES:?}"

# 读整个文件到 $data，保留全部换行
slurp() {
  data=""
  IFS= read -r -d '' data <"$1" || :
}

line="$name $*"
line="${line//$'\n'/ }"
printf '%s\n' "$line" >>"$FAKE_LOG"

n=0
while IFS= read -r _; do n=$((n + 1)); done <"$FAKE_LOG"
for arg in "$@"; do
  case "$arg" in
    *file://*)
      # fileb:// 不匹配此模式；需要时再加
      path="${arg#*file://}"
      [ ! -f "$path" ] || cp "$path" "$FAKE_FILES/$n-${path##*/}"
      ;;
  esac
done

# 不读走 stdin 的话，管道写端可能收到 SIGPIPE，pipefail 下时好时坏
case "$line " in
  *" --password-stdin "*) cat >/dev/null ;;
esac

match=""
for dir in "$FAKE_RESPONSES"/*/; do
  [ -f "${dir}key" ] || continue
  slurp "${dir}key"
  while [[ $data == *$'\n' ]]; do data="${data%$'\n'}"; done
  # shellcheck disable=SC2254  # 键本来就是通配模式
  case "$line " in
    $data" "*) match="$dir" ;;
  esac
done

if [ -z "$match" ]; then
  printf '[假命令] 没有匹配的响应：%s\n' "$line" >&2
  # 脚本可能吞掉 99，另记一份让用例结束时查
  printf '%s\n' "$line" >>"${FAKE_LOG%/*}/unmatched"
  exit 99
fi

call=0
if [ -f "${match}calls" ]; then
  slurp "${match}calls"
  call="$data"
fi
call=$((call + 1))
printf '%s' "$call" >"${match}calls"
while [ ! -f "${match}${call}" ]; do call=$((call - 1)); done

if [ -f "${match}stderr" ]; then
  slurp "${match}stderr"
  printf '%s' "$data" >&2
fi
slurp "${match}${call}.rc"
rc="$data"
slurp "${match}${call}"
if [ "$rc" -eq 0 ]; then
  printf '%s' "$data"
else
  printf '%s' "$data" >&2
fi
exit "$rc"
