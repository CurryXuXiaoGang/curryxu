#!/usr/bin/env bash
# 所有假命令共用的实现；键与响应的规则见 ../harness.sh 开头。
set -euo pipefail

name="$1"
shift
: "${FAKE_LOG:?}" "${FAKE_RESPONSES:?}" "${FAKE_FILES:?}"

line="$name $*"
line="${line//$'\n'/ }"
printf '%s\n' "$line" >>"$FAKE_LOG"

n="$(wc -l <"$FAKE_LOG" | tr -d ' ')"
for arg in "$@"; do
  case "$arg" in
    *file://*)
      # fileb:// 不匹配此模式；需要时再加
      path="${arg#*file://}"
      [ ! -f "$path" ] || cp "$path" "$FAKE_FILES/$n-$(basename "$path")"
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
  key="$(cat "${dir}key")"
  # shellcheck disable=SC2254  # 键本来就是通配模式
  case "$line " in
    $key" "*) match="$dir" ;;
  esac
done

if [ -z "$match" ]; then
  printf '[假命令] 没有匹配的响应：%s\n' "$line" >&2
  # 脚本可能吞掉 99，另记一份让用例结束时查
  printf '%s\n' "$line" >>"$(dirname "$FAKE_LOG")/unmatched"
  exit 99
fi

call=0
[ ! -f "${match}calls" ] || call="$(cat "${match}calls")"
call=$((call + 1))
printf '%s' "$call" >"${match}calls"
while [ ! -f "${match}${call}" ]; do call=$((call - 1)); done

[ ! -f "${match}stderr" ] || cat "${match}stderr" >&2
rc="$(cat "${match}${call}.rc")"
if [ "$rc" -eq 0 ]; then
  cat "${match}${call}"
else
  cat "${match}${call}" >&2
fi
exit "$rc"
