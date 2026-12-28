#!/usr/bin/env bash
# 检查登录服务镜像：以非 root 运行、带 RDS 根证书与协议原文、不含 .env、私钥与源码，
# 用生产配置能启动、缺数据库配置时拒绝启动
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

# 以下两项按生产配置启动镜像。数据库地址是假的（连不上不影响 /healthz），
# 密钥现场生成、只放在环境变量里，不落盘；docker 参数只写变量名，值不进进程列表
export APP_ENV=production
export AUTH_SITE_ORIGIN=https://curryxu.com
export AUTH_SECRETARY_ORIGIN=https://mysecretary.curryxu.com
export AUTH_BLOG_ORIGIN=https://blog.curryxu.com
export AUTH_COOKIE_DOMAIN=curryxu.com
export SES_REGION=ap-southeast-1 SES_FROM_ADDRESS=no-reply@curryxu.com
export DB_HOST=db.invalid DB_NAME=curryxu DB_USER=curryxu_app
DB_PASSWORD="$(openssl rand -hex 16)"
AUTH_CODE_HMAC_SECRET="$(openssl rand -hex 32)"
AUTH_ORIGIN_SECRETS="$(openssl rand -hex 32)"
AUTH_SIGNING_PRIVATE_KEY="$(openssl genrsa 2048 2>/dev/null)"
AUTH_TOTP_KEY="$(openssl rand -hex 32)"
export DB_PASSWORD AUTH_CODE_HMAC_SECRET AUTH_ORIGIN_SECRETS AUTH_SIGNING_PRIVATE_KEY AUTH_TOTP_KEY

ENV_NAMES="APP_ENV AUTH_SITE_ORIGIN AUTH_SECRETARY_ORIGIN AUTH_BLOG_ORIGIN AUTH_COOKIE_DOMAIN
  SES_REGION SES_FROM_ADDRESS DB_NAME DB_USER DB_PASSWORD
  AUTH_CODE_HMAC_SECRET AUTH_ORIGIN_SECRETS AUTH_SIGNING_PRIVATE_KEY AUTH_TOTP_KEY"

CONTAINER="curryxu-auth-check-$$"
remove_container() { docker rm -f "$CONTAINER" >/dev/null 2>&1 || true; }
trap remove_container EXIT

# start_container [额外的变量名…]
start_container() {
  local name args=()
  for name in $ENV_NAMES "$@"; do args+=(-e "$name"); done
  remove_container
  docker run -d --name "$CONTAINER" --network none "${args[@]}" "$IMAGE" >/dev/null
}

running() { [ "$(docker inspect --format '{{.State.Running}}' "$CONTAINER")" = "true" ]; }

HEALTHZ="fetch('http://127.0.0.1:4000/healthz').then((r) => process.exit(r.status === 200 ? 0 : 1), () => process.exit(1))"
start_container DB_HOST
healthy=0
for _ in $(seq 1 30); do
  if docker exec "$CONTAINER" node -e "$HEALTHZ" 2>/dev/null; then healthy=1; break; fi
  running || break
  sleep 1
done
if [ "$healthy" = 1 ]; then
  pass "⑦生产配置启动"
else
  fail "⑦生产配置启动" "/healthz 没有返回 200：$(docker logs "$CONTAINER" 2>&1 | tail -3 | tr '\n' ' ')"
fi

start_container
for _ in $(seq 1 30); do
  running || break
  sleep 1
done
if running; then
  fail "⑧缺 DB_HOST 拒绝启动" "30 秒后进程仍在运行"
elif [ "$(docker inspect --format '{{.State.ExitCode}}' "$CONTAINER")" != 0 ] &&
  docker logs "$CONTAINER" 2>&1 | grep 'config_invalid' | grep -q 'DB_HOST'; then
  pass "⑧缺 DB_HOST 拒绝启动"
else
  fail "⑧缺 DB_HOST 拒绝启动" "退出了，但不是因为缺 DB_HOST"
fi

exit "$FAIL"
