#!/usr/bin/env bash
# 线上检查。不需要 AWS 凭证，在 GitHub Actions 里跑（本机和公司网络可能访问不了域名）。
# 用法：smoke.sh [https://域名]。默认 https://curryxu.com；其他地址按预检处理（域名记录还没指向本站时填分发的默认域名），
# 跳过只对正式域名有意义的项（http 重定向、直连负载均衡）。
# 秘书的健康检查不是 200 时只打印「提示」，不算失败；直连经 shared.curryxu.com，不依赖秘书的域名。
# 每次运行会用掉当前出口地址一分钟内的登录额度，一分钟内重跑会失败。
set -euo pipefail

SITE=https://curryxu.com
SECURITY_HEADERS="Content-Security-Policy Strict-Transport-Security X-Content-Type-Options X-Frame-Options Referrer-Policy"
FAILED=0
STATUS="" HEADERS="" BODY="" HEADER=""

pass() { printf '通过 %s\n' "$1"; }
fail() {
  printf '失败 %s：%s\n' "$1" "$2"
  FAILED=1
}

# 结果放 STATUS、HEADERS、BODY；连不上时 STATUS 是 000，BODY 是 curl 的报错
fetch() {
  local raw
  if ! raw="$(curl -sS -i --suppress-connect-headers --max-time 15 "$@" 2>&1)"; then
    STATUS=000 HEADERS="" BODY="$raw"
    return 0
  fi
  raw="${raw//$'\r'/}"
  HEADERS="${raw%%$'\n\n'*}"
  BODY=""
  [ "$HEADERS" = "$raw" ] || BODY="${raw#*$'\n\n'}"
  STATUS="${HEADERS#* }"
  STATUS="${STATUS%%[[:space:]]*}"
}

# 响应头名不分大小写（HTTP/2 一律小写）
header() {
  local line
  HEADER=""
  shopt -s nocasematch
  while IFS= read -r line; do
    case "$line" in
      "$1:"*)
        HEADER="${line#*:}"
        HEADER="${HEADER# }"
        ;;
    esac
  done <<<"$HEADERS"
  shopt -u nocasematch
}

actual() {
  if [ "$STATUS" = 000 ]; then
    printf '%s' "$BODY"
  else
    printf '状态码 %s' "$STATUS"
  fi
}

# 参数：项目名 期望状态码
expect_status() {
  if [ "$STATUS" = "$2" ]; then pass "$1"; else fail "$1" "应为 $2，实际 $(actual)"; fi
}

# 参数：路径 期望状态码
check_page() {
  local name missing="" h
  name="$1 页面"
  fetch "$BASE$1"
  if [ "$STATUS" != "$2" ]; then
    fail "$name" "应为 $2，实际 $(actual)"
    return 0
  fi
  for h in $SECURITY_HEADERS; do
    header "$h"
    [ -n "$HEADER" ] || missing="${missing} ${h}"
  done
  if [ -z "$missing" ]; then
    pass "${name}（$2，带安全响应头）"
  else
    fail "$name" "缺响应头${missing}"
  fi
}

# 参数：项目名 子串。查刚取到的响应头 Cache-Control
expect_cache() {
  header Cache-Control
  case "$HEADER" in
    *"$2"*) pass "$1" ;;
    *) fail "$1" "Cache-Control 应含 $2，实际 ${HEADER:-没有}（$(actual)）" ;;
  esac
}

# 参数：项目名 路径 响应体里要有的子串。接口不许命中 CDN 缓存
check_api() {
  fetch "$BASE$2"
  header x-cache
  case "$STATUS $HEADER" in
    "200 "*[Hh]it\ from*) fail "$1" "被缓存了：x-cache 是 ${HEADER}" ;;
    "200 "*)
      case "$BODY" in
        *"$3"*) pass "$1" ;;
        *) fail "$1" "响应体没有 $3" ;;
      esac
      ;;
    *) fail "$1" "应为 200，实际 $(actual)" ;;
  esac
}

# 参数：第几次。账号随机（不存在），来源地址每次伪造一个不同的
login() {
  fetch -H "Origin: $SITE" -H 'Content-Type: application/json' -H "X-Forwarded-For: 203.0.113.$1" \
    --data "{\"email\":\"smoke-${NONCE}-$1@example.com\",\"password\":\"not-a-real-password\"}" \
    "$BASE/api/auth/login"
}

# 参数：项目名 直连时附加的 curl 参数
check_direct() {
  local name="$1"
  shift
  fetch --connect-to curryxu.com:443:shared.curryxu.com:443 "$@" "$SITE/api/auth/jwks.json"
  case "$STATUS $BODY" in
    "403 "*'"kid"'*) fail "$name" "状态码 403 但响应体带公钥" ;;
    "403 "*) pass "$name" ;;
    *) fail "$name" "应为 403，实际 $(actual)" ;;
  esac
}

main() {
  [ $# -le 1 ] || {
    echo "用法：smoke.sh [https://域名]" >&2
    exit 1
  }
  BASE="${1:-$SITE}"
  BASE="${BASE%/}"
  [[ $BASE =~ ^https://[A-Za-z0-9.-]+$ ]] || {
    echo "地址要写成 https://域名：$BASE" >&2
    exit 1
  }
  local live=0 assets asset url i
  NONCE="$$-$RANDOM$RANDOM"
  if [ "$BASE" = "$SITE" ]; then
    live=1
  else
    echo "预检模式（${BASE}）：跳过 http 重定向与直连负载均衡两项"
  fi

  check_page / 200
  expect_cache "/ 入口每次回源确认" no-cache
  # 页面本身取不到时 BODY 里没有资源引用，落到下面的失败
  assets="$(printf '%s' "$BODY" | grep -oE '/assets/[A-Za-z0-9._~-]+' | sort -u)" || assets=""
  [ -n "$assets" ] || fail "/assets" "主页没有引用任何 /assets/ 文件"
  for asset in $assets; do
    fetch "$BASE$asset"
    expect_cache "$asset 长期缓存" immutable
  done
  check_page /login 200
  check_page /download 200
  check_page /news 200
  check_page /no-such-page 404

  if [ "$live" -eq 1 ]; then
    fetch http://curryxu.com/login
    header Location
    # 各层重定向可能写出 :443
    case "$STATUS $HEADER" in
      "301 $SITE/login" | "301 $SITE:443/login") pass "http://curryxu.com/login 重定向到 HTTPS" ;;
      *) fail "http://curryxu.com/login" "应为 301 到 $SITE/login，实际 $(actual)，Location ${HEADER:-没有}" ;;
    esac
  fi

  check_api "jwks 公钥" /api/auth/jwks.json '"kid"'
  check_api "/api/legal/version" /api/legal/version ''
  check_api "/api/auth/session 未登录" /api/auth/session '"status":"anonymous"'

  # 401 说明请求一路走到了数据库
  login 1
  expect_status "不存在的账号登录得 401" 401
  fetch --data '' "$BASE/api/auth/refresh"
  expect_status "续期请求缺 Origin 得 403" 403
  for i in 2 3 4 5 6 7 8 9 10; do
    login "$i"
  done
  # 限流阈值是每分钟 10 次：第 10 次就被拦说明下一项的 429 证明不了什么
  expect_status "第 10 次登录仍是 401" 401
  login 11
  expect_status "第 11 次登录被限流（伪造 X-Forwarded-For 无效）" 429

  if [ "$live" -eq 1 ]; then
    check_direct "直连负载均衡、不带回源密钥得 403"
    check_direct "直连负载均衡、带错回源密钥得 403" -H 'X-Origin-Verify: wrong'
  fi

  # 秘书可能是主动停掉的，只提示
  url=https://mysecretary.curryxu.com/health
  fetch "$url"
  if [ "$STATUS" = 200 ]; then pass "$url"; else printf '提示 %s：应为 200，实际 %s\n' "$url" "$(actual)"; fi

  url=https://blog.curryxu.com/healthz
  fetch "$url"
  expect_status "$url" 200

  # 不带令牌应被拒。得 404 说明博客没有这个接口，注销通知会一直送不到
  url=https://blog.curryxu.com/api/v1/internal/account-events
  fetch --data '' "$url"
  expect_status "$url" 401

  [ "$FAILED" -eq 0 ] || {
    echo "线上检查没有通过"
    exit 1
  }
  echo "线上检查全部通过"
}

main "$@"
