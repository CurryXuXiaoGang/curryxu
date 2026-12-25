# shellcheck shell=bash
# shellcheck disable=SC2034  # 变量跨文件使用：本文件与 release-web.sh、rollback-web.sh
# release-web.sh 与 rollback-web.sh 共用，须在 common.sh 之后 source。
# 旧资源永远不删：发布前打开的页面还要取得到它引用的文件。

EDGE_STACK=curryxu-com-edge
# 只有 assets/ 里的文件名带哈希，其余每次都要回源确认
CACHE_ASSETS='public, max-age=31536000, immutable'
CACHE_ENTRY=no-cache

read_edge() {
  bucket="$(stack_output "$EDGE_STACK" WebBucketName)"
  distribution="$(stack_output "$EDGE_STACK" DistributionId)"
}

# 参数：本地目录。入口 index.html 最后传，前面任一步失败线上的入口不变
publish_entry_last() {
  aws_cli s3 cp "$1" "s3://${bucket}/site/" --recursive --exclude 'assets/*' --exclude index.html \
    --cache-control "$CACHE_ENTRY" || die "上传失败，线上入口未改"
}

publish_index() {
  aws_cli s3 cp "$1/index.html" "s3://${bucket}/site/index.html" --cache-control "$CACHE_ENTRY" ||
    die "上传 index.html 失败"
}

# 等失效完成再返回，紧接着的线上检查才看得到新页面
invalidate() {
  local id
  id="$(aws_cli cloudfront create-invalidation --distribution-id "$distribution" --paths '/*' \
    --query Invalidation.Id --output text)" || die "文件已换好，但缓存失效失败；重跑本脚本"
  aws_cli cloudfront wait invalidation-completed --distribution-id "$distribution" --id "$id" ||
    die "缓存失效 ${id} 迟迟没有完成"
}
