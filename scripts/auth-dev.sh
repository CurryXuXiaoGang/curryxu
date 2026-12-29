#!/usr/bin/env bash
# Why: 本机联调登录服务：起 compose 的 postgres，建独立的库并迁移，再前台启动服务。
# Ctrl-C 只退出服务，postgres 留给下次。兼容 bash 3.2（macOS 自带）。
set -euo pipefail

cd "$(dirname "$0")/.."

# 全部可用环境变量覆盖；地址见 docs/contracts/login.md §14
: "${APP_ENV:=local}"
: "${PORT:=4000}"
: "${POSTGRES_PORT:=5432}"
: "${AUTH_SITE_ORIGIN:=http://localhost:5174}"
: "${AUTH_SECRETARY_ORIGIN:=http://localhost:5173}"
: "${AUTH_BLOG_ORIGIN:=http://localhost:3001}"
: "${AUTH_COOKIE_DOMAIN:=}"
: "${EMAIL_PROVIDER:=mock}"
: "${DB_HOST:=localhost}"
: "${DB_PORT:=$POSTGRES_PORT}"
# 单独的库：本机的 `curryxu` 库里可能还有旧博客建过的 `users` 表，共用会撞表
: "${DB_NAME:=curryxu_auth}"
: "${DB_USER:=curryxu}"
: "${DB_PASSWORD:=curryxu}"
export APP_ENV PORT POSTGRES_PORT AUTH_SITE_ORIGIN AUTH_SECRETARY_ORIGIN AUTH_BLOG_ORIGIN
export AUTH_COOKIE_DOMAIN EMAIL_PROVIDER DB_HOST DB_PORT DB_NAME DB_USER DB_PASSWORD

docker compose up -d --wait postgres

databases="$(docker compose exec -T postgres psql -U curryxu -d curryxu -tAc 'SELECT datname FROM pg_database')"
if ! grep -qxF -- "$DB_NAME" <<<"$databases"; then
    docker compose exec -T postgres createdb -U curryxu "$DB_NAME"
fi

# auth-migrate 会先编译，下面直接用编译产物启动
make auth-migrate

cd apps/auth
exec node dist/main.js
