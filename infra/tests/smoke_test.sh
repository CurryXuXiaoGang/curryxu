# shellcheck shell=bash
# 由 run.sh source。

SMOKE="$INFRA_DIR/smoke.sh"
_SITE=https://curryxu.com
_PREVIEW=https://d111.cloudfront.net
_BLOG_EVENTS=https://blog.curryxu.com/api/v1/internal/account-events
_NL=$'\r\n'
_CSP="Content-Security-Policy: default-src 'none'"
_SEC="Strict-Transport-Security: max-age=31536000${_NL}X-Content-Type-Options: nosniff${_NL}X-Frame-Options: DENY${_NL}referrer-policy: strict-origin-when-cross-origin"
_PAGE='<script type="module" src="/assets/index-abc.js"></script><link rel="stylesheet" href="/assets/index-abc.css">'

# 参数：状态码 响应头 响应体
_http() {
  printf 'HTTP/2 %s\r\n%s\r\n\r\n%s' "$1" "$2" "$3"
}

# 参数：访问的根地址
_site_responses() {
  local _
  set_resp "curl *$1/" "$(_http 200 "$_CSP$_NL$_SEC${_NL}Cache-Control: no-cache" "$_PAGE")"
  set_resp "curl *$1/login" "$(_http 200 "$_CSP$_NL$_SEC" "$_PAGE")"
  set_resp "curl *$1/download" "$(_http 200 "$_CSP$_NL$_SEC" "$_PAGE")"
  set_resp "curl *$1/news" "$(_http 200 "$_CSP$_NL$_SEC" "$_PAGE")"
  set_resp "curl *$1/no-such-page" "$(_http 404 "$_CSP$_NL$_SEC" 'not found')"
  set_resp "curl *$1/assets/*" "$(_http 200 'cache-control: public, max-age=31536000, immutable' x)"
  set_resp "curl *$1/api/auth/jwks.json" "$(_http 200 'x-cache: Miss from cloudfront' '{"keys":[{"kid":"k1"}]}')"
  set_resp "curl *$1/api/legal/version" "$(_http 200 'x-cache: Miss from cloudfront' '{"version":"1"}')"
  set_resp "curl *$1/api/auth/session" "$(_http 200 'x-cache: Miss from cloudfront' '{"status":"anonymous"}')"
  set_resp "curl *$1/api/auth/refresh" "$(_http 403 '' '{}')"
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    add_resp "curl *$1/api/auth/login" "$(_http 401 '' '{}')"
  done
  add_resp "curl *$1/api/auth/login" "$(_http 429 '' '{}')"
  set_resp 'curl *https://mysecretary.curryxu.com/health' "$(_http 200 '' ok)"
  set_resp 'curl *https://blog.curryxu.com/healthz' "$(_http 200 '' ok)"
  set_resp "curl *$_BLOG_EVENTS" "$(_http 401 '' '{}')"
}

_live_responses() {
  _site_responses "$_SITE"
  set_resp 'curl *http://curryxu.com/login' "$(_http 301 'Location: https://curryxu.com:443/login' '')"
  set_resp 'curl *--connect-to*' "$(_http 403 '' Forbidden)"
}

_preview_responses() {
  _site_responses "$_PREVIEW"
}

_line_of() {
  grep -F -- "$1" "$FAKE_LOG"
}

begin_case "全部通过"
fixture live _live_responses
run_cmd bash "$SMOKE"
assert_exit "$RC" 0
assert_output_lacks "$OUT" "失败"
for _item in '/ ' '/login' '/download 页面' '/news 页面' '/no-such-page' 'http://curryxu.com/login' '/assets/index-abc.js' \
  '/assets/index-abc.css' 'jwks' '/api/legal/version' '/api/auth/session' '不存在的账号' 'Origin' \
  '直连' '第 11 次' 'mysecretary' 'blog'; do
  assert_contains "$OUT" "$_item"
done
# 每个请求都有超时
while IFS= read -r _line; do
  assert_contains "$_line" "--max-time 15"
done <"$FAKE_LOG"
assert_called '--connect-to curryxu.com:443:shared.curryxu.com:443'
assert_called '-H X-Origin-Verify:'
# 不带密钥和带错密钥各一次
_direct="$(_line_of '--connect-to')"
assert_contains "$(printf '%s\n' "$_direct" | grep -c .)" 2
assert_contains "$(printf '%s\n' "$_direct" | grep -cF 'X-Origin-Verify')" 1
assert_output_lacks "$_direct" mysecretary
# 11 次登录，伪造的来源地址各不相同，账号不存在且带本站 Origin
_logins="$(_line_of '/api/auth/login')"
assert_contains "n=$(printf '%s\n' "$_logins" | grep -c .)" "n=11"
assert_contains "n=$(printf '%s\n' "$_logins" | grep -oE 'X-Forwarded-For: [0-9.]+' | sort -u | grep -c .)" "n=11"
assert_contains "n=$(printf '%s\n' "$_logins" | grep -cF 'Origin: https://curryxu.com')" "n=11"
assert_output_lacks "$(_line_of '/api/auth/refresh')" 'Origin:'
# 博客的账号事件接口：POST，不带任何令牌
assert_contains "$OUT" "通过 $_BLOG_EVENTS"
_events="$(_line_of "$_BLOG_EVENTS")"
assert_contains "$_events" "--data"
assert_output_lacks "$_events" 'Authorization'
end_case

begin_case "线上检查在 GitHub Actions 里运行 / 博客没有账号事件接口：得 404 判失败"
fixture live _live_responses
set_resp "curl *$_BLOG_EVENTS" "$(_http 404 '' 'not found')"
run_cmd bash "$SMOKE"
assert_exit "$RC" 1
assert_contains "$OUT" "失败 ${_BLOG_EVENTS}：应为 401，实际 状态码 404"
end_case

begin_case "响应头缺失"
fixture live _live_responses
set_resp "curl *$_SITE/login" "$(_http 200 "$_SEC" x)"
run_cmd bash "$SMOKE"
assert_exit "$RC" 1
assert_contains "$OUT" "失败 /login"
assert_contains "$OUT" "Content-Security-Policy"
# 一项失败不挡后面的项
assert_called 'https://blog.curryxu.com/healthz'
end_case

begin_case "静态页面经 HTTPS 提供 / 明文、不存在的地址与直接读桶：404 页缺头也算失败"
fixture live _live_responses
set_resp "curl *$_SITE/no-such-page" "$(_http 404 "$_CSP" x)"
run_cmd bash "$SMOKE"
assert_exit "$RC" 1
assert_contains "$OUT" "Strict-Transport-Security"
end_case

begin_case "301 目标不带 :443 也算通过"
fixture live _live_responses
set_resp 'curl *http://curryxu.com/login' "$(_http 301 'location: https://curryxu.com/login' '')"
run_cmd bash "$SMOKE"
assert_exit "$RC" 0
end_case

begin_case "静态页面经 HTTPS 提供 / 明文、不存在的地址与直接读桶：301 指到别处判失败并打印实际值"
fixture live _live_responses
set_resp 'curl *http://curryxu.com/login' "$(_http 301 'Location: https://example.com/login' '')"
run_cmd bash "$SMOKE"
assert_exit "$RC" 1
assert_contains "$OUT" "https://example.com/login"
end_case

begin_case "接口与页面同源且只经 CDN / 绕过 CDN：直连得 200 判失败"
fixture live _live_responses
set_resp 'curl *--connect-to*' "$(_http 200 '' '{"keys":[{"kid":"k1"}]}')"
run_cmd bash "$SMOKE"
assert_exit "$RC" 1
assert_contains "$OUT" "失败 直连"
assert_contains "$OUT" "200"
end_case

begin_case "接口与页面同源且只经 CDN / 伪造来源地址：第 11 次得 401 判失败"
fixture live _live_responses
set_resp "curl *$_SITE/api/auth/login" "$(_http 401 '' '{}')"
run_cmd bash "$SMOKE"
assert_exit "$RC" 1
assert_contains "$OUT" "失败 第 11 次"
assert_contains "$OUT" "401"
end_case

begin_case "接口与页面同源且只经 CDN / 伪造来源地址：第 10 次就被限流判失败"
fixture live _live_responses
set_resp "curl *$_SITE/api/auth/login" "$(_http 401 '' '{}')"
for _ in 2 3 4 5 6 7 8 9; do
  add_resp "curl *$_SITE/api/auth/login" "$(_http 401 '' '{}')"
done
add_resp "curl *$_SITE/api/auth/login" "$(_http 429 '' '{}')"
run_cmd bash "$SMOKE"
assert_exit "$RC" 1
assert_contains "$OUT" "失败 第 10 次"
end_case

begin_case "接口与页面同源且只经 CDN / 经 CDN 访问接口：接口被缓存判失败"
fixture live _live_responses
set_resp "curl *$_SITE/api/auth/jwks.json" "$(_http 200 'x-cache: Hit from cloudfront' '{"keys":[{"kid":"k1"}]}')"
run_cmd bash "$SMOKE"
assert_exit "$RC" 1
assert_contains "$OUT" "Hit from cloudfront"
end_case

begin_case "静态发布不使旧页面失效 / 发布前打开的页面、发布后打开：入口可长期缓存、资源不带 immutable 判失败"
fixture live _live_responses
set_resp "curl *$_SITE/" "$(_http 200 "$_CSP$_NL$_SEC${_NL}Cache-Control: max-age=60" "$_PAGE")"
set_resp "curl *$_SITE/assets/*" "$(_http 200 'Cache-Control: no-cache' x)"
run_cmd bash "$SMOKE"
assert_exit "$RC" 1
assert_contains "$OUT" "max-age=60"
assert_contains "$OUT" "失败 /assets/index-abc.js"
end_case

begin_case "页面没有引用任何资源判失败"
fixture live _live_responses
set_resp "curl *$_SITE/" "$(_http 200 "$_CSP$_NL$_SEC${_NL}Cache-Control: no-cache" '<p>old site</p>')"
run_cmd bash "$SMOKE"
assert_exit "$RC" 1
assert_contains "$OUT" "失败 /assets"
end_case

begin_case "连不上时逐项失败而不是中途退出"
fixture live _live_responses
set_resp 'curl *https://blog.curryxu.com/healthz' 'curl: (28) timed out' 28
run_cmd bash "$SMOKE"
assert_exit "$RC" 1
assert_contains "$OUT" "失败 https://blog.curryxu.com/healthz"
assert_contains "$OUT" "timed out"
assert_contains "$OUT" "线上检查没有通过"
end_case

begin_case "线上检查在 GitHub Actions 里运行 / 秘书已停只提示：域名解析不了"
fixture live _live_responses
set_resp 'curl *https://mysecretary.curryxu.com/health' 'curl: (6) Could not resolve host: mysecretary.curryxu.com' 6
run_cmd bash "$SMOKE"
assert_exit "$RC" 0
assert_contains "$OUT" "提示 https://mysecretary.curryxu.com/health"
assert_contains "$OUT" "Could not resolve host"
assert_output_lacks "$OUT" "失败"
assert_called 'https://blog.curryxu.com/healthz'
end_case

begin_case "线上检查在 GitHub Actions 里运行 / 秘书已停只提示：得 503"
fixture live _live_responses
set_resp 'curl *https://mysecretary.curryxu.com/health' "$(_http 503 '' unavailable)"
run_cmd bash "$SMOKE"
assert_exit "$RC" 0
assert_contains "$OUT" "提示 https://mysecretary.curryxu.com/health"
assert_contains "$OUT" "503"
assert_output_lacks "$OUT" "失败"
end_case

begin_case "线上检查在 GitHub Actions 里运行 / 指定分发默认域名预检：预检模式不发直连与明文请求"
fixture preview _preview_responses
run_cmd bash "$SMOKE" "$_PREVIEW"
assert_exit "$RC" 0
assert_not_called '--connect-to'
assert_not_called 'http://curryxu.com'
assert_called "$_PREVIEW/api/auth/login"
assert_contains "$OUT" "预检"
end_case

begin_case "地址带结尾斜杠结果相同"
fixture preview _preview_responses
run_cmd bash "$SMOKE" "$_PREVIEW/"
assert_exit "$RC" 0
assert_not_called 'cloudfront.net//'
end_case

begin_case "线上地址带结尾斜杠仍是线上模式"
fixture live _live_responses
run_cmd bash "$SMOKE" "$_SITE/"
assert_exit "$RC" 0
assert_called '--connect-to'
end_case

begin_case "地址不是 https 根地址时拒绝"
for _u in http://curryxu.com https://curryxu.com/login curryxu.com "https://a.test -o x"; do
  run_cmd bash "$SMOKE" "$_u"
  assert_exit "$RC" 1
done
assert_not_called 'curl '
end_case
