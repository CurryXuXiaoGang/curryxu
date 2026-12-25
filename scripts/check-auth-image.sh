#!/usr/bin/env bash
# 检查登录服务镜像：以非 root 运行、带 RDS 根证书与协议原文、不含 .env、私钥与源码
#
# Usage: scripts/check-auth-image.sh [IMAGE]    （默认 curryxu-auth:local，须先构建好）

set -euo pipefail

IMAGE="${1:-curryxu-auth:local}"
CA=/app/certs/rds-global-bundle.pem
FAIL=0

pass() { printf '通过 %s\n' "$1"; }
fail() { printf '失败 %s：%s\n' "$1" "$2"; FAIL=1; }

# 以 root 查找文件，免得因为读不了而漏掉
in_image() {
  docker run --rm --network none --user 0 --entrypoint sh "$IMAGE" -c "$1"
}

USER_VAL="$(docker inspect --format '{{.Config.User}}' "$IMAGE")"
if [ "$USER_VAL" = "node" ]; then
  pass "①运行用户"
else
  fail "①运行用户" "Config.User=${USER_VAL:-（空）}，期望 node"
fi

# 用镜像自己的默认用户读，确认服务进程读得到
if docker run --rm --network none --entrypoint sh "$IMAGE" -c "test -r $CA && test -s $CA"; then
  pass "②RDS 根证书"
else
  fail "②RDS 根证书" "$CA 不存在、为空或服务用户读不了"
fi

# check_absent <名称> <列出违规文件的命令>；命令本身出错时 set -e 让脚本失败
check_absent() {
  local found
  found="$(in_image "$2")"
  if [ -z "$found" ]; then
    pass "$1"
  else
    fail "$1" "$(printf '%s' "$found" | head -10 | tr '\n' ' ')"
  fi
}

PRUNE="find /app -name node_modules -prune -o -type f"
check_absent "③没有 .env" "$PRUNE \\( -name .env -o -name '.env.*' \\) -print"
check_absent "④没有 TypeScript 源码" "$PRUNE -name '*.ts' ! -name '*.d.ts' -print"
check_absent "⑤没有私钥" "$PRUNE -exec grep -l 'PRIVATE KEY' {} +; true"

CONTENT=/app/dist/legal/content
if docker run --rm --network none --entrypoint sh "$IMAGE" -c \
  "for f in terms.zh terms.en privacy.zh privacy.en; do test -s $CONTENT/\$f.html || exit 1; done"; then
  pass "⑥协议原文"
else
  fail "⑥协议原文" "$CONTENT 下四份 HTML 不全"
fi

exit "$FAIL"
