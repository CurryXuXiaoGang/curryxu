# shellcheck shell=bash
# 由 run.sh source。

RELEASE_WEB="$INFRA_DIR/release-web.sh"
ROLLBACK_WEB="$INFRA_DIR/rollback-web.sh"
_TAG=0a1b2c3d
_BUCKET=curryxu-com-web-123456789012-ap-southeast-1
_S3="s3://$_BUCKET"
_LONG='--cache-control public, max-age=31536000, immutable'
_SHORT='--cache-control no-cache'

_web_output() {
  set_resp "aws cloudformation describe-stacks --stack-name curryxu-com-edge*OutputKey==*'$1'*" "$2"
}

_web_responses() {
  _web_output WebBucketName "$_BUCKET"
  _web_output DistributionId E111
  set_resp 'pnpm' ''
  set_resp 'aws s3 cp' ''
  set_resp 'aws s3api list-objects-v2' "releases/$_TAG/index.html"
  set_resp 'aws cloudfront create-invalidation' I222
  set_resp 'aws cloudfront wait invalidation-completed' ''
}

# 假 pnpm 不产出文件，构建结果由用例先放好
web_fixture() {
  fixture web _web_responses
  export HOME_APP_DIR="$CASE_DIR/home"
  mkdir -p "$HOME_APP_DIR/dist/assets"
  : >"$HOME_APP_DIR/dist/index.html"
  : >"$HOME_APP_DIR/dist/404.css"
  : >"$HOME_APP_DIR/dist/assets/index-abc.js"
}

_assert_cache() {
  local line
  line="$(grep -F "$1" "$FAKE_LOG")"
  assert_contains "$line " " $2 "
}

# 早报数据在 aidaily 的桶里：网页的发布和回退只许碰本站桶
_assert_only_web_bucket() {
  local line word words seen=0
  while IFS= read -r line; do
    case "$line" in *'s3 cp '*) ;; *) continue ;; esac
    seen=1
    case "$line" in *ai-daily-*) _fail "碰了早报桶：$line" ;; esac
    read -r -a words <<<"$line"
    for word in "${words[@]}"; do
      case "$word" in
        "s3://$_BUCKET/"*) ;;
        s3://*) _fail "不是本站桶：$word" ;;
      esac
    done
  done <"$FAKE_LOG"
  [ "$seen" -eq 1 ] || _fail "日志里没有 s3 cp"
}

_assert_nothing_deleted() {
  assert_not_called '--delete'
  assert_not_called 's3 rm'
  assert_not_called 'delete-object'
}

begin_case "静态发布不使旧页面失效 / 发布前打开的页面、发布后打开：发布静态页的顺序与缓存头；网页发布不影响早报"
web_fixture
export VITE_HOME_ORIGIN=http://a.test
run_cmd bash "$RELEASE_WEB" "$_TAG"
unset VITE_HOME_ORIGIN
assert_exit "$RC" 0
_D="$HOME_APP_DIR/dist"
assert_line_order "pnpm --dir $HOME_APP_DIR install --frozen-lockfile" \
  "pnpm --dir $HOME_APP_DIR build" \
  "s3 cp $_D/assets $_S3/site/assets/ --recursive" \
  "s3 cp $_D $_S3/site/ --recursive --exclude assets/* --exclude index.html" \
  "s3 cp $_D $_S3/releases/$_TAG/ --recursive --exclude assets/*" \
  "s3 cp $_D/index.html $_S3/site/index.html" \
  'cloudfront create-invalidation --distribution-id E111 --paths /*' \
  'cloudfront wait invalidation-completed --distribution-id E111 --id I222'
_assert_cache "$_S3/site/assets/" "$_LONG"
_assert_cache "$_S3/site/ --recursive" "$_SHORT"
_assert_cache "$_S3/releases/$_TAG/" "$_SHORT"
_assert_cache "$_S3/site/index.html" "$_SHORT"
_assert_nothing_deleted
_assert_only_web_bucket
end_case

begin_case "构建前清掉 VITE_*_ORIGIN"
web_fixture
export VITE_HOME_ORIGIN=http://a.test VITE_BLOG_ORIGIN=http://c.test
# 假命令不记环境变量，这里换成记录环境的 pnpm
mkdir "$CASE_DIR/bin"
printf '#!/bin/sh\nenv >>"%s/env"\n' "$CASE_DIR" >"$CASE_DIR/bin/pnpm"
chmod +x "$CASE_DIR/bin/pnpm"
PATH="$CASE_DIR/bin:$PATH" run_cmd bash "$RELEASE_WEB" "$_TAG"
unset VITE_HOME_ORIGIN VITE_BLOG_ORIGIN
assert_exit "$RC" 0
_slurp "$CASE_DIR/env"
assert_contains "$_DATA" 'PATH='
assert_output_lacks "$_DATA" '_ORIGIN='
end_case

begin_case "构建时测试用的自媒体配置是空的"
web_fixture
export VITE_SOCIAL_FIXTURE='{"x":{"url":"https://example.com/x"}}'
mkdir "$CASE_DIR/bin"
printf '#!/bin/sh\nenv >>"%s/env"\n' "$CASE_DIR" >"$CASE_DIR/bin/pnpm"
chmod +x "$CASE_DIR/bin/pnpm"
PATH="$CASE_DIR/bin:$PATH" run_cmd bash "$RELEASE_WEB" "$_TAG"
unset VITE_SOCIAL_FIXTURE
assert_exit "$RC" 0
_slurp "$CASE_DIR/env"
assert_contains "$_DATA" 'PATH='
# 要显式设成空串：只 unset 的话 Vite 还会从 apps/home 的 .env 文件里读到
assert_contains $'\n'"$_DATA"$'\n' $'\nVITE_SOCIAL_FIXTURE=\n'
end_case

begin_case "构建失败时什么都不上传"
web_fixture
set_resp "pnpm --dir $HOME_APP_DIR build" 'boom' 1
run_cmd bash "$RELEASE_WEB" "$_TAG"
assert_exit "$RC" 1
assert_not_called 'aws s3'
end_case

for _missing in index.html assets; do
  begin_case "构建结果缺 ${_missing} 时什么都不上传"
  web_fixture
  rm -rf "$HOME_APP_DIR/dist/${_missing}"
  run_cmd bash "$RELEASE_WEB" "$_TAG"
  assert_exit "$RC" 1
  assert_contains "$OUT" "$_missing"
  assert_not_called 'aws s3'
  assert_not_called 'create-invalidation'
  end_case
done

for _prefix in site/assets/ 'site/ ' "releases/$_TAG/"; do
  begin_case "上传 ${_prefix}失败时入口不上传"
  web_fixture
  set_resp "aws s3 cp * $_S3/${_prefix% }" 'upload failed' 1
  run_cmd bash "$RELEASE_WEB" "$_TAG"
  assert_exit "$RC" 1
  assert_not_called "$_S3/site/index.html"
  assert_not_called 'create-invalidation'
  end_case
done

begin_case "网页发布不影响早报 / 回滚静态页"
web_fixture
run_cmd bash "$ROLLBACK_WEB" "$_TAG"
assert_exit "$RC" 0
assert_line_order "s3api list-objects-v2 --bucket $_BUCKET --prefix releases/$_TAG/index.html" \
  "s3 cp $_S3/releases/$_TAG/ " \
  "$_S3/site/ --recursive --exclude assets/* --exclude index.html" \
  "$_S3/site/index.html" \
  'cloudfront create-invalidation --distribution-id E111 --paths /*'
_assert_cache "$_S3/site/ --recursive" "$_SHORT"
_assert_cache "$_S3/site/index.html" "$_SHORT"
assert_not_called 'site/assets'
assert_not_called 'pnpm'
_assert_nothing_deleted
_assert_only_web_bucket
end_case

begin_case "回滚时取不回旧版本就不动线上"
web_fixture
set_resp "aws s3 cp $_S3/releases/$_TAG/" 'download failed' 1
run_cmd bash "$ROLLBACK_WEB" "$_TAG"
assert_exit "$RC" 1
assert_not_called "$_S3/site/"
assert_not_called 'create-invalidation'
end_case

begin_case "版本不存在时没有任何写调用"
web_fixture
set_resp 'aws s3api list-objects-v2' None
run_cmd bash "$ROLLBACK_WEB" "$_TAG"
assert_exit "$RC" 1
assert_contains "$OUT" '不存在'
assert_not_called 's3 cp'
assert_not_called 'create-invalidation'
end_case

begin_case "静态页脚本版本号写错时什么都不调用"
for _script in "$RELEASE_WEB" "$ROLLBACK_WEB"; do
  run_cmd bash "$_script" main
  assert_exit "$RC" 1
  assert_contains "$OUT" '用法'
done
assert_not_called 'aws '
assert_not_called 'pnpm'
end_case

unset HOME_APP_DIR
