#!/usr/bin/env bash
# 把 curryxu.com 移到新分发（new）或移回旧分发（old）。两个分发都不停用。在 owner 本机运行，可重复运行。
# 旧分发的配置平时不改；只有两个分发都没有这个别名时，old 才用 update-distribution 把它加回去。
# 用法：cutover.sh new|old [--associate-alias]
# --associate-alias：不试 update-domain-association，直接用备用办法（先写 TXT 记录）。
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"
# shellcheck source=lib/cf.sh
. "$(dirname "$0")/lib/cf.sh"

INFRA_DIR="$(cd "$(dirname "$0")" && pwd)"
USAGE="用法：cutover.sh new|old [--associate-alias]"
FALLBACK=0

edge_deploy() {
  bash "$INFRA_DIR/edge.sh" --attach-domain "$1"
}

require_enabled() {
  local enabled
  enabled="$(aws_cli cloudfront get-distribution-config --id "$1" \
    --query 'DistributionConfig.Enabled' --output text)" || die "读不到分发 $1，什么都没改"
  case "$enabled" in
    True | true) ;;
    *) die "分发 $1 没有启用（${enabled}），不能把域名移过去" ;;
  esac
}

associate() { # 分发 ID、它的 cloudfront.net 域名
  log "写 TXT 记录 _.${DOMAIN}，再用 associate-alias 移别名"
  change_records "{\"Action\":\"UPSERT\",\"ResourceRecordSet\":{\"Name\":\"_.${DOMAIN}.\",\"Type\":\"TXT\",\"TTL\":60,\"ResourceRecords\":[{\"Value\":\"\\\"$2\\\"\"}]}}"
  aws_cli cloudfront associate-alias --target-distribution-id "$1" --alias "$DOMAIN" ||
    die "associate-alias 失败。TXT 记录刚写入，CloudFront 可能还查不到：过几分钟用同样的参数重跑。一直失败且 ${DOMAIN} 打不开时，在控制台给分发 $1 加备用域名 ${DOMAIN}"
}

# 用法：move_alias 分发 ID 它的域名。调用前提：另一个分发现在带着别名
move_alias() {
  local id="$1" domain="$2" etag err errf aliases
  if [ "$FALLBACK" = 1 ]; then
    associate "$id" "$domain"
  else
    # --if-match 要的是目标分发现在的版本号
    etag="$(aws_cli cloudfront get-distribution-config --id "$id" --query ETag --output text)" ||
      die "读不到分发 ${id} 的版本号，别名没有动"
    log "update-domain-association：把 ${DOMAIN} 移到分发 ${id}"
    errf="$(mktemp "${TMPDIR:-/tmp}/cutover.XXXXXX")" || die "建不了临时文件"
    if aws_cli cloudfront update-domain-association --domain "$DOMAIN" \
      --target-resource "DistributionId=${id}" --if-match "$etag" >/dev/null 2>"$errf"; then
      rm -f "$errf"
    else
      err="$(cat "$errf")"
      rm -f "$errf"
      # 超时之类的错误下请求可能已经生效
      aliases="$(dist_aliases "$id")"
      if has_domain "$aliases"; then
        log "命令报错，但别名已经在分发 ${id} 上：${err}"
        return 0
      fi
      case "$err" in
        *AccessDenied*)
          [ "$id" != "$OLD_DIST_ID" ] || die "没有权限移别名：${err}
可以改用备用办法：infra/cutover.sh old --associate-alias"
          die "没有权限移别名：${err}"
          ;;
      esac
      # 回退时站点正等着切回去，什么错都换备用办法试；切换时只认源分发没停用这一类
      if [ "$id" != "$OLD_DIST_ID" ]; then
        case "$err" in
          *IllegalUpdate* | *[Dd]isabl*) ;;
          *) die "移别名失败：${err}
如果原因是源分发没有停用（两个分发都不要停用），加 --associate-alias 重跑" ;;
        esac
      fi
      log "update-domain-association 失败：${err}"
      associate "$id" "$domain"
    fi
  fi
  aliases="$(dist_aliases "$id")"
  has_domain "$aliases" ||
    die "命令返回成功，但分发 ${id} 上读不到别名 ${DOMAIN}。到控制台确认别名在哪个分发上，再重跑"
}

# 别名没有分发持有时（移别名之后的部署回滚会造成），移动类接口对这种情况没有说明，直接改旧分发的配置
restore_old_alias() {
  local dir etag aliases
  require_cmd python3
  dir="$(backup_dir)"
  mkdir -p "$dir" || die "建不了目录 ${dir}"
  aws_cli cloudfront get-distribution-config --id "$OLD_DIST_ID" --output json >"$dir/old-before-restore.json" ||
    die "读不到旧分发的配置"
  etag="$(python3 -I -c '
import json, sys
with open(sys.argv[1]) as f:
    data = json.load(f)
config = data["DistributionConfig"]
items = config["Aliases"].get("Items") or []
if sys.argv[3] not in items:
    items.append(sys.argv[3])
config["Aliases"] = {"Quantity": len(items), "Items": items}
with open(sys.argv[2], "w") as f:
    json.dump(config, f)
print(data["ETag"])
' "$dir/old-before-restore.json" "$dir/old-restore.json" "$DOMAIN")" || die "改不了旧分发的配置"
  log "两个分发都没有别名 ${DOMAIN}，用 update-distribution 加回旧分发"
  aws_cli cloudfront update-distribution --id "$OLD_DIST_ID" --if-match "$etag" \
    --distribution-config "file://$dir/old-restore.json" >/dev/null ||
    die "别名没有加回旧分发。如果报 CNAMEAlreadyExists，说明别的分发持有它，到控制台确认"
  aliases="$(dist_aliases "$OLD_DIST_ID")"
  has_domain "$aliases" || die "更新返回成功，但旧分发上读不到别名 ${DOMAIN}，到控制台确认"
}

# 第二次部署失败时 CloudFormation 回滚会把分发改回不带别名的配置，别名可能因此哪个分发都不在
attach_domain() {
  local aliases
  if edge_deploy true; then
    log "切换完成：${DOMAIN} 在分发 ${NEW_ID} 上。根域名记录没有改"
    return 0
  fi
  printf '[错误] 别名移动之后的部署失败。\n' >&2
  if ! aliases="$(dist_aliases "$NEW_ID")"; then
    die "现在读不到别名在哪里。先用手机流量打开 https://${DOMAIN}（这台电脑访问不了），或在 Actions 里运行 smoke：打不开就马上运行 infra/cutover.sh old；正常就在栈 ${EDGE_STACK} 不再是 *_IN_PROGRESS 后重跑 infra/cutover.sh new"
  fi
  if has_domain "$aliases"; then
    die "别名仍在新分发上，站点由新分发提供。栈参数 AttachDomain 还没跟上：查 describe-stack-events 修掉原因，等栈不再是 *_IN_PROGRESS，重跑 infra/cutover.sh new；要回退运行 infra/cutover.sh old"
  fi
  die "别名不在新分发上了（回滚摘掉了它），${DOMAIN} 现在可能打不开。马上运行 infra/cutover.sh old 切回旧站；查清原因之前不要再切换"
}

# 根域名记录只许指向这两个分发之一，读不到或认不出时在任何写操作之前停下。
# ROOTS_ON_NEW=1 表示有记录指向新分发
check_roots() {
  local type target
  ROOTS_ON_NEW=0
  for type in A AAAA; do
    target="$(root_target "$type")"
    case "$target" in
      "$OLD_DOMAIN") ;;
      "$NEW_DOMAIN") ROOTS_ON_NEW=1 ;;
      *) die "${DOMAIN} 的 ${type} 记录指向 ${target}，既不是旧分发也不是新分发，什么都没改" ;;
    esac
  done
}

cutover_new() {
  local old_aliases new_aliases aliases dir file
  old_aliases="$(dist_aliases "$OLD_DIST_ID")"
  new_aliases="$(dist_aliases "$NEW_ID")"
  check_roots

  if has_domain "$new_aliases"; then
    local attach
    attach="$(edge_param AttachDomain)" || die "读不到栈 ${EDGE_STACK} 的参数"
    if [ "$attach" = true ]; then
      local state
      state="$(aws_cli cloudfront get-distribution --id "$NEW_ID" --query Distribution.Status --output text)" ||
        die "读不到分发 ${NEW_ID} 的状态"
      log "别名已经在新分发 ${NEW_ID} 上，栈也一致，没有要做的（分发状态 ${state}）"
      [ "$state" = Deployed ] || log "改动还没有全部生效，等分发变成 Deployed 再做线上检查"
      return 0
    fi
    log "别名已经在新分发上，只补栈参数"
    attach_domain
    return 0
  fi

  require_enabled "$NEW_ID"
  dir="$(backup_dir)"
  mkdir -p "$dir" || die "建不了目录 ${dir}"
  file="$dir/old-distribution-$(date +%Y%m%d-%H%M%S).json"
  aws_cli cloudfront get-distribution-config --id "$OLD_DIST_ID" --output json >"$file" &&
    [ -s "$file" ] || die "存不下旧分发的配置，什么都没改"
  log "旧分发配置已存到 ${file}"

  # 先把模板等其他改动部署掉：移别名之后那次部署只改 AttachDomain，失败回滚的机会最小
  log "移别名之前先按原值部署一次"
  if ! edge_deploy false; then
    has_domain "$old_aliases" || die "移别名之前的部署失败，而且两个分发现在都没有别名 ${DOMAIN}，站点可能打不开。现在运行 infra/cutover.sh old，查清原因之后再切换"
    die "移别名之前的部署失败，别名没有动。修掉原因后重跑"
  fi

  if has_domain "$old_aliases"; then
    move_alias "$NEW_ID" "$NEW_DOMAIN"
    attach_domain
  else
    # 没有分发带着别名时无从移动，部署时直接加上
    log "两个分发都没有别名 ${DOMAIN}，直接按 AttachDomain=true 部署"
    attach_domain
    aliases="$(dist_aliases "$NEW_ID")"
    has_domain "$aliases" || die "部署完成，但分发 ${NEW_ID} 上读不到别名 ${DOMAIN}，到控制台确认"
  fi
}

cutover_old() {
  local old_aliases new_aliases attach
  old_aliases="$(dist_aliases "$OLD_DIST_ID")"
  new_aliases="$(dist_aliases "$NEW_ID")"
  require_enabled "$OLD_DIST_ID"
  check_roots
  # 先改回 DNS，再移别名
  if [ "$ROOTS_ON_NEW" = 1 ]; then
    point_roots "$OLD_DOMAIN"
  fi

  if has_domain "$old_aliases"; then
    log "别名已经在旧分发 ${OLD_DIST_ID} 上"
  elif has_domain "$new_aliases"; then
    move_alias "$OLD_DIST_ID" "$OLD_DOMAIN"
  else
    restore_old_alias
  fi

  attach="$(edge_param AttachDomain)" ||
    die "别名已经在旧分发上，站点已经切回；读不到栈 ${EDGE_STACK} 的参数，稍后重跑 infra/cutover.sh old"
  if [ "$attach" != false ]; then
    edge_deploy false ||
      die "别名已经在旧分发上，站点已经切回；只是栈参数没跟上。查清原因后重跑 infra/cutover.sh old"
  fi
  log "回退完成：${DOMAIN} 在旧分发上"
}

main() {
  case "$# ${1:-} ${2:-}" in
    "1 new " | "1 old ") ;;
    "2 new --associate-alias" | "2 old --associate-alias") FALLBACK=1 ;;
    *) die "$USAGE" ;;
  esac
  require_cmd aws
  # 本机存的分发配置带账号号码
  umask 077
  # 只生成参数骨架，不发请求；CLI 太旧时要在任何写操作之前停下
  aws_cli cloudfront update-domain-association --generate-cli-skeleton input >/dev/null 2>&1 ||
    die "这个 AWS CLI 不认识 cloudfront update-domain-association，先升级 AWS CLI"
  read_new_distribution
  "cutover_$1"
}

main "$@"
