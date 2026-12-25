#!/usr/bin/env bash
# 删除切换前的旧站资源（分发、OAC、桶）。默认只检查和列清单，带 --delete 才删。在 owner 本机运行。
# 证书、证书的验证记录和所有 DNS 记录都不动：新分发和 ALB 证书还靠它们。
# 用法：cleanup-old.sh [--delete]
# --delete 要在终端里输入确认词。
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"
# shellcheck source=lib/cf.sh
. "$(dirname "$0")/lib/cf.sh"

BUCKET=""
# 旧分发已经删掉（上次删到一半）
GONE=0

check_records() {
  local type target others
  for type in A AAAA; do
    target="$(root_target "$type")"
    [ "$target" = "$NEW_DOMAIN" ] ||
      die "${DOMAIN} 的 ${type} 记录指向 ${target}，不是新分发，不能删旧资源"
  done
  # 不看 TXT：回退时写的 _.curryxu.com 值是旧分发域名，只用于移别名，不承载访问
  others="$(aws_cli route53 list-resource-record-sets --hosted-zone-id "$ZONE_ID" \
    --query "ResourceRecordSets[?Type!='TXT' && (AliasTarget.DNSName=='${OLD_DOMAIN}.' || ResourceRecords[?contains(Value, '${OLD_DOMAIN}')])].[Name, Type]" \
    --output text)" || die "读不到托管区的记录"
  case "$others" in
    "" | None) ;;
    *) die "还有记录指向旧分发 ${OLD_DOMAIN}：
${others}" ;;
  esac
}

# 现在的线上状态仍然允许删旧资源。确认前后各查一次：等人输入时线上可能被改过
check_new() {
  local aliases attach
  aliases="$(dist_aliases "$NEW_ID")"
  has_domain "$aliases" || die "别名 ${DOMAIN} 不在新分发 ${NEW_ID} 上，不能删旧资源"
  attach="$(edge_param AttachDomain)" || die "读不到栈 ${EDGE_STACK} 的参数"
  [ "$attach" = true ] || die "栈的 AttachDomain 是 ${attach}，切换没有做完，不能删旧资源"
  check_records
}

old_config() {
  aws_cli cloudfront get-distribution-config --id "$OLD_DIST_ID" --query "$1" --output text
}

check_old_distribution() {
  local errf err aliases origins oac
  errf="$(mktemp "${TMPDIR:-/tmp}/cleanup.XXXXXX")" || die "建不了临时文件"
  if ! aliases="$(old_config 'DistributionConfig.Aliases.Items' 2>"$errf")"; then
    err="$(cat "$errf")"
    rm -f "$errf"
    case "$err" in
      *NoSuchDistribution*) GONE=1 ;;
      *) die "读不到旧分发 ${OLD_DIST_ID}：${err}" ;;
    esac
    BUCKET="$(cat "$(backup_dir)/old-bucket" 2>/dev/null)" ||
      die "旧分发已经不在，本机也没记下它的桶名，在控制台确认后手工处理"
  else
    rm -f "$errf"
    case "$aliases" in
      "" | None) ;;
      *) die "旧分发 ${OLD_DIST_ID} 还挂着别名：${aliases}" ;;
    esac
    origins="$(old_config 'DistributionConfig.Origins.Items[].DomainName')" || die "读不到旧分发的源站"
    case "$origins" in
      *[[:space:]]*) die "旧分发的源站不止一个，和预期不符：${origins}" ;;
      *.s3.amazonaws.com | *.s3.*.amazonaws.com | *.s3-*.amazonaws.com) BUCKET="${origins%%.s3*}" ;;
      *) die "旧分发的源站不是 S3 桶：${origins}" ;;
    esac
    oac="$(old_config 'DistributionConfig.Origins.Items[].OriginAccessControlId')" || die "读不到旧分发的 OAC"
    [ "$oac" = "$OLD_OAC_ID" ] || die "旧分发用的 OAC 是 ${oac}，不是 ${OLD_OAC_ID}"
  fi
  # 只认旧站的桶名前缀，新站的桶是 curryxu-com-web-*
  case "$BUCKET" in
    curryxu-com-site-*[!a-z0-9-]*) die "桶名不对：${BUCKET}" ;;
    curryxu-com-site-*) ;;
    *) die "要删的桶应当是 curryxu-com-site-*，实际：${BUCKET:-没有}" ;;
  esac
}

# 本机没有列举和删除对象版本的权限，开过版本控制的桶删不空
check_bucket() {
  local errf err versioning
  errf="$(mktemp "${TMPDIR:-/tmp}/cleanup.XXXXXX")" || die "建不了临时文件"
  if versioning="$(aws_cli s3api get-bucket-versioning --bucket "$BUCKET" \
    --query Status --output text 2>"$errf")"; then
    rm -f "$errf"
    case "$versioning" in
      "" | None) ;;
      *) die "桶 ${BUCKET} 开过版本控制（${versioning}），脚本删不掉对象版本。让 owner 在控制台清空并删除" ;;
    esac
  else
    err="$(cat "$errf")"
    rm -f "$errf"
    case "$GONE $err" in
      "1 "*NoSuchBucket*) BUCKET="" ;;
      *) die "读不到桶 ${BUCKET}：${err}" ;;
    esac
  fi
}

show_plan() {
  local now requests
  if [ "$GONE" = 1 ]; then
    printf '旧分发 %s 已经删掉。\n' "$OLD_DIST_ID"
  else
    now="$(date +%s)"
    # CloudFront 的指标只在 us-east-1
    requests="$(aws_cli cloudwatch get-metric-statistics --region us-east-1 --namespace AWS/CloudFront \
      --metric-name Requests --dimensions "Name=DistributionId,Value=${OLD_DIST_ID}" Name=Region,Value=Global \
      --start-time "$((now - 604800))" --end-time "$now" --period 86400 --statistics Sum \
      --query 'sum(Datapoints[].Sum)' --output text)" || die "读不到旧分发的请求数"
    printf '旧分发近 7 天请求数：%s\n' "$requests"
  fi
  printf '将删除：\n  CloudFront 分发 %s（%s）\n  源访问控制 %s\n  S3 桶 %s（连同全部对象）\n' \
    "$OLD_DIST_ID" "$OLD_DOMAIN" "$OLD_OAC_ID" "${BUCKET:-（已删掉）}"
}

confirm() {
  local answer=""
  printf '%s\n' "删除前请 owner 确认：" \
    "  1. 秘书和 App 里没有 ${DOMAIN}/download 链接" \
    "  2. APK 能从 GitHub Releases 拿到" \
    "删除后不能再用 cutover.sh old 回退。都确认了就输入 ${DOMAIN}：" >&2
  read -r answer || true
  [ "$answer" = "$DOMAIN" ] || die "没有确认，什么都没删"
}

# 读旧分发配置，打印“是否启用 版本号”，另存一份停用后的配置。
# 别名检查和版本号出自同一次读取：之后有人加别名，带 --if-match 的写会失败
read_old_for_delete() {
  local dir="$1"
  aws_cli cloudfront get-distribution-config --id "$OLD_DIST_ID" --output json >"$dir/old-before-delete.json" ||
    die "读不到旧分发的配置"
  python3 -I -c '
import json, sys
with open(sys.argv[1]) as f:
    data = json.load(f)
config = data["DistributionConfig"]
if config["Aliases"]["Quantity"] != 0:
    sys.exit("旧分发的配置里有别名，不停用也不删除")
print(config["Enabled"], data["ETag"])
config["Enabled"] = False
with open(sys.argv[2], "w") as f:
    json.dump(config, f)
' "$dir/old-before-delete.json" "$dir/old-disabled.json"
}

delete_distribution() {
  local dir out enabled etag
  dir="$(backup_dir)"
  out="$(read_old_for_delete "$dir")" || die "旧分发没有停用"
  read -r enabled etag <<<"$out"
  case "$enabled" in
    True)
      log "停用旧分发"
      aws_cli cloudfront update-distribution --id "$OLD_DIST_ID" --if-match "$etag" \
        --distribution-config "file://$dir/old-disabled.json" >/dev/null
      ;;
    False) ;;
    *) die "读不出旧分发是否启用：${enabled}" ;;
  esac
  log "等停用部署完成（通常几分钟到十几分钟）"
  aws_cli cloudfront wait distribution-deployed --id "$OLD_DIST_ID" ||
    die "没等到部署完成，稍后重跑"
  out="$(read_old_for_delete "$dir")" || die "旧分发没有删除"
  read -r enabled etag <<<"$out"
  [ "$enabled" = False ] || die "旧分发又被启用了，没有删除"
  aws_cli cloudfront delete-distribution --id "$OLD_DIST_ID" --if-match "$etag"
}

delete_oac() {
  local errf etag err
  errf="$(mktemp "${TMPDIR:-/tmp}/cleanup.XXXXXX")" || die "建不了临时文件"
  if etag="$(aws_cli cloudfront get-origin-access-control --id "$OLD_OAC_ID" \
    --query ETag --output text 2>"$errf")"; then
    rm -f "$errf"
    aws_cli cloudfront delete-origin-access-control --id "$OLD_OAC_ID" --if-match "$etag"
  else
    err="$(cat "$errf")"
    rm -f "$errf"
    case "$err" in
      *NoSuchOriginAccessControl*) ;;
      *) die "读不到 OAC ${OLD_OAC_ID}：${err}" ;;
    esac
  fi
}

main() {
  local delete=0 dir
  case "$# ${1:-}" in
    "0 ") ;;
    "1 --delete") delete=1 ;;
    *) die "用法：cleanup-old.sh [--delete]" ;;
  esac
  if [ "$delete" = 1 ] && [ ! -t 0 ]; then
    die "--delete 要在终端里运行，确认词不接受管道或重定向"
  fi
  require_cmd aws python3
  # 本机存的分发配置带账号号码
  umask 077
  read_new_distribution
  check_new
  check_old_distribution
  check_bucket
  show_plan
  if [ "$delete" = 0 ]; then
    log "检查通过。确认要删再运行 infra/cleanup-old.sh --delete"
    return 0
  fi
  confirm
  check_new

  # 分发删掉之后就查不到桶名了，先记下
  dir="$(backup_dir)"
  mkdir -p "$dir" || die "建不了目录 ${dir}"
  [ -z "$BUCKET" ] || printf '%s\n' "$BUCKET" >"$dir/old-bucket"
  [ "$GONE" = 1 ] || delete_distribution
  delete_oac
  if [ -n "$BUCKET" ]; then
    aws_cli s3 rm "s3://$BUCKET" --recursive >/dev/null
    aws_cli s3api delete-bucket --bucket "$BUCKET"
  fi
  log "旧资源删完了"
}

main "$@"
