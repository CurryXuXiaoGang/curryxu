#!/usr/bin/env bash
# 生成和更换登录服务的密钥（Secrets Manager：curryxu-com/auth），owner 在本机运行。
# 用法：secrets.sh init | origin 1|2|3 | signing 1|2|3 | signing-leaked | code-hmac | totp-key
# 每步一条命令，上一步检查通过再做下一步。中途失败时按报错里写的命令继续
# （下一步会先确认上一步已经生效）。
# 没有额外公钥时 AUTH_EXTRA_PUBLIC_KEYS 存一个空格：Fargate 能否注入空值没有把握，登录服务会去掉空白。
# 密钥值只经临时目录里的文件传递：不进参数、变量和输出。
set -euo pipefail
# shellcheck source=lib/common.sh
. "$(dirname "$0")/lib/common.sh"

SECRET=curryxu-com/auth
CLUSTER=mysecretary
SERVICE=curryxu-com-auth
# 访问令牌 15 分钟加 30 秒时钟偏差
OLD_KEY_SECONDS=930
POLL_SECONDS="${SECRETS_POLL_SECONDS:-10}"
POLL_TRIES="${SECRETS_POLL_TRIES:-30}"
BASE_SH="${BASE_SH:-$(dirname "$0")/base.sh}"
EDGE_SH="${EDGE_SH:-$(dirname "$0")/edge.sh}"
DIR=""
# 等待中失败时告诉 owner 接着运行什么
NEXT=""

usage() {
  die "用法：secrets.sh init | origin 1|2|3 | signing 1|2|3 | signing-leaked | code-hmac | totp-key"
}

# ---------------------------------------------------------------- 密钥读写

gen_key() {
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$DIR/$1" 2>/dev/null ||
    die "生成 RSA 密钥失败"
}

gen_hex() {
  openssl rand -hex -out "$DIR/$1" 32 || die "生成随机值失败"
}

public_of() {
  openssl pkey -in "$DIR/$1" -pubout -out "$DIR/$2" 2>/dev/null || die "从私钥导出公钥失败"
}

# 参数是一段 python：d 是当前密钥（init 时为空），f(名) 读临时目录里的文件。
# 出错信息里可能带密钥内容，所以丢掉 stderr
py() {
  python3 -I -c '
import json, os, sys
folder, code = sys.argv[1], sys.argv[2]
def f(name):
    with open(os.path.join(folder, name)) as fh:
        return fh.read().strip()
current = os.path.join(folder, "current.json")
d = json.loads(f("current.json")) if os.path.exists(current) else {}
exec(code)
' "$DIR" "$1" 2>/dev/null
}

# 参数：这次有意改动的键（空格分开，删掉的键前面加 -），改 d 的 python 代码。
# 写盘要用 with：不然写失败会被吞掉，传上去的是半截内容
edit() {
  py "$2
with open(os.path.join(folder, 'next.json'), 'w') as fh:
    json.dump(d, fh)" || die "处理密钥 ${SECRET} 的内容失败，没有上传"
  check_next "$1" || die "改完的密钥 ${SECRET} 回读核对不过，没有上传"
}

# 上传前从磁盘回读 next.json：有意改动之外的键和值必须和原来一模一样
check_next() {
  python3 -I -c '
import json, os, sys
def load(name):
    with open(os.path.join(sys.argv[1], name)) as fh:
        return json.load(fh)
old = load("current.json") if os.path.exists(os.path.join(sys.argv[1], "current.json")) else {}
new = load("next.json")
names = sys.argv[2].split()
removed = {n[1:] for n in names if n.startswith("-")}
written = {n for n in names if not n.startswith("-")}
kept = lambda d: {k: v for k, v in d.items() if k not in written | removed}
if not (kept(new) == kept(old) and written <= set(new) and not removed & set(new)):
    sys.exit(1)
' "$DIR" "$1" 2>/dev/null
}

read_secret() {
  aws_cli secretsmanager get-secret-value --secret-id "$SECRET" \
    --query SecretString --output text >"$DIR/current.json" ||
    die "读不到密钥 ${SECRET}；首次运行 infra/secrets.sh init"
}

upload() {
  aws_cli secretsmanager put-secret-value --secret-id "$SECRET" \
    --secret-string "file://$DIR/next.json" >/dev/null || die "写密钥 ${SECRET} 失败"
  log "密钥已更新"
  # 后面的部署要等很久，用不到的明文不留着
  rm -f "$DIR"/*
}

# 长时间等待前删掉读出来的明文：等待后要重读，留着只会被当成新值写回去
forget_secret() {
  rm -f "$DIR/current.json"
}

# 参数：判断状态的函数、应有的状态。等待期间别处可能换过密钥，拿旧内容写回会把它撤销
reread_secret() {
  local state
  read_secret
  state="$("$1")"
  [ "$state" = "$2" ] ||
    die "等待期间密钥被别处改过（状态从 $2 变成 ${state}），没有写入。查清后按当前状态运行 infra/secrets.sh"
}

# ---------------------------------------------------------------- 让新值生效

# 当前部署：id、状态、发起时间、最后更新时间
deployment() {
  aws_cli ecs describe-services --cluster "$CLUSTER" --services "$SERVICE" \
    --query "services[0].deployments[?status=='PRIMARY'] | [0].[id,rolloutState,createdAt,updatedAt]" \
    --output text
}

service_exists() {
  local found
  found="$(aws_cli ecs describe-services --cluster "$CLUSTER" --services "$SERVICE" \
    --query "services[?status=='ACTIVE'].serviceName | [0]" --output text)" || die "查询服务 ${SERVICE} 失败"
  case "$found" in
    "" | None) return 1 ;;
  esac
}

# 任务启动时才读密钥，所以要换一批任务
restart_service() {
  forget_secret
  if ! service_exists; then
    log "服务 ${SERVICE} 还不存在，跳过重启"
    return 0
  fi
  log "重启服务 ${SERVICE}"
  local id line now_id state try=1
  id="$(aws_cli ecs update-service --cluster "$CLUSTER" --service "$SERVICE" --force-new-deployment \
    --query "service.deployments[?status=='PRIMARY'].id | [0]" --output text)" || die "重启服务失败。查清原因后${NEXT}"
  aws_cli ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE" ||
    die "等服务稳定超时或失败。查清原因后${NEXT}"
  # 断路器回滚后服务一样是「稳定」的，但跑的还是旧任务、旧密钥
  while :; do
    line="$(deployment)" || die "查询服务 ${SERVICE} 失败。之后${NEXT}"
    read -r now_id state _ <<<"$line"
    [ "$now_id" = "$id" ] || break
    [ "$state" != COMPLETED ] || return 0
    # 服务稳定后 rolloutState 可能稍晚才变
    [ "$state" = IN_PROGRESS ] && [ "$try" -lt "$POLL_TRIES" ] || break
    try=$((try + 1))
    sleep "$POLL_SECONDS"
  done
  die "这次重启没有完成（可能已被回滚），服务可能还在用旧密钥。查清原因后${NEXT}"
}

apply_base() {
  forget_secret
  bash "$BASE_SH" || die "base 栈部署失败。查清原因后${NEXT}"
}

apply_edge() {
  forget_secret
  bash "$EDGE_SH" || die "edge 栈部署失败。查清原因后${NEXT}"
  local id
  id="$(stack_output curryxu-com-edge DistributionId)"
  log "等分发 ${id} 部署完成"
  aws_cli cloudfront wait distribution-deployed --id "$id" || die "分发没有部署完成。查清原因后${NEXT}"
}

# ---------------------------------------------------------------- 子命令

init() {
  local err
  if aws_cli secretsmanager describe-secret --secret-id "$SECRET" --query ARN --output text \
    >/dev/null 2>"$DIR/err"; then
    log "密钥 ${SECRET} 已经存在，保持原值"
    return 0
  fi
  err="$(cat "$DIR/err")"
  case "$err" in
    *ResourceNotFoundException*) ;;
    *) die "查询密钥 ${SECRET} 失败：$err" ;;
  esac
  gen_key key.pem
  gen_hex hmac
  gen_hex origin
  gen_hex totp
  edit 'AUTH_SIGNING_PRIVATE_KEY AUTH_EXTRA_PUBLIC_KEYS AUTH_CODE_HMAC_SECRET AUTH_ORIGIN_SECRETS ORIGIN_SEND ORIGIN_ALT AUTH_TOTP_KEY' \
    'origin = f("origin")
d = {"AUTH_SIGNING_PRIVATE_KEY": f("key.pem"), "AUTH_EXTRA_PUBLIC_KEYS": " ",
     "AUTH_CODE_HMAC_SECRET": f("hmac"), "AUTH_ORIGIN_SECRETS": origin,
     "ORIGIN_SEND": origin, "ORIGIN_ALT": origin, "AUTH_TOTP_KEY": f("totp")}'
  aws_cli secretsmanager create-secret --name "$SECRET" --secret-string "file://$DIR/next.json" \
    --tags Key=Project,Value=curryxu-com >/dev/null || die "创建密钥 ${SECRET} 失败"
  log "密钥 ${SECRET} 已创建"
}

# 接受列表固定写成「旧,新」，由 ORIGIN_SEND 在哪一位看出做到了哪一步
origin_state() {
  py 'send, alt = d["ORIGIN_SEND"], d["ORIGIN_ALT"]
accepted = d["AUTH_ORIGIN_SECRETS"].split(",")
if send == alt and accepted == [send]:
    print("idle")
elif send != alt and accepted == [send, alt]:
    print("added")
elif send != alt and accepted == [alt, send]:
    print("swapped")
else:
    sys.exit(1)' || die "密钥里的回源密钥三项对不上，先手工查清"
}

origin() {
  local step="$1" state
  NEXT="重跑 infra/secrets.sh origin ${step}"
  read_secret
  state="$(origin_state)"
  case "$step:$state" in
    1:idle)
      NEXT="运行 infra/secrets.sh origin 2（origin 1 已经写入，不能重跑；origin 2 会先重做重启和 base 部署）"
      gen_hex new
      edit 'ORIGIN_ALT AUTH_ORIGIN_SECRETS' 'd["ORIGIN_ALT"] = f("new")
d["AUTH_ORIGIN_SECRETS"] = d["ORIGIN_SEND"] + "," + d["ORIGIN_ALT"]'
      upload
      restart_service
      apply_base
      ;;
    2:added)
      # 分发一旦发新值，服务和负载均衡必须已经认得它
      restart_service
      apply_base
      reread_secret origin_state added
      edit 'ORIGIN_SEND ORIGIN_ALT' 'd["ORIGIN_SEND"], d["ORIGIN_ALT"] = d["ORIGIN_ALT"], d["ORIGIN_SEND"]'
      upload
      apply_edge
      ;;
    2:swapped) apply_edge ;;
    3:swapped)
      # 分发还在发旧值时去掉它，全部请求都会 403
      apply_edge
      reread_secret origin_state swapped
      edit 'ORIGIN_ALT AUTH_ORIGIN_SECRETS' 'd["ORIGIN_ALT"] = d["AUTH_ORIGIN_SECRETS"] = d["ORIGIN_SEND"]'
      upload
      apply_base
      restart_service
      ;;
    3:idle)
      log "密钥里已经只剩一个值，只重新部署 base、重启服务"
      apply_base
      restart_service
      ;;
    *) die "现在的状态是 ${state}（idle=没在更换，added=做完 ①，swapped=做完 ②），不能做第 ${step} 步" ;;
  esac
}

signing_state() {
  py 'if "AUTH_NEXT_PRIVATE_KEY" in d:
    print("prepared")
else:
    print("switched" if d["AUTH_EXTRA_PUBLIC_KEYS"].strip() else "idle")' || die "读不懂密钥 ${SECRET} 的内容"
}

# 旧任务停掉之前一直用旧私钥签发，所以要从换任务完成时算起，不能只看写密钥的时间
check_old_key_expired() {
  local written line=""
  written="$(aws_cli secretsmanager list-secret-version-ids --secret-id "$SECRET" \
    --query "Versions[?contains(VersionStages,'AWSCURRENT')].CreatedDate | [0]" --output text)" ||
    die "查不到密钥版本时间"
  if service_exists; then
    line="$(deployment)" || die "查询服务 ${SERVICE} 失败"
  fi
  python3 -I -c '
import datetime, sys, time
def ts(s):
    try:
        return float(s)
    except ValueError:
        return datetime.datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()
written, line, need = ts(sys.argv[1]), sys.argv[2].split(), int(sys.argv[3])
since = written
if line:
    _, state, created, updated = line
    if state != "COMPLETED" or ts(created) < written:
        sys.exit("换私钥之后服务还没有换完任务，先重新运行 infra/secrets.sh signing 2")
    since = max(since, ts(updated))
left = need - (time.time() - since)
if left > 0:
    sys.exit("旧私钥签的令牌可能还没过期：要满 %d 秒，还差 %d 秒" % (need, left + 1))
' "$written" "$line" "$OLD_KEY_SECONDS" || die "没有删旧公钥"
}

signing() {
  local step="$1" state
  NEXT="重跑 infra/secrets.sh signing ${step}"
  read_secret
  state="$(signing_state)"
  case "$step:$state" in
    1:idle)
      NEXT="运行 infra/secrets.sh signing 2（signing 1 已经写入，不能重跑；signing 2 会先重做重启）"
      gen_key new.pem
      public_of new.pem new.pub
      edit 'AUTH_EXTRA_PUBLIC_KEYS AUTH_NEXT_PRIVATE_KEY' 'd["AUTH_EXTRA_PUBLIC_KEYS"] = f("new.pub")
d["AUTH_NEXT_PRIVATE_KEY"] = f("new.pem")'
      upload
      restart_service
      ;;
    2:prepared)
      # 换私钥前，所有任务都要已经公开新公钥
      restart_service
      reread_secret signing_state prepared
      py 'open(os.path.join(folder, "old.pem"), "w").write(d["AUTH_SIGNING_PRIVATE_KEY"] + "\n")' ||
        die "读不出当前私钥"
      public_of old.pem old.pub
      edit 'AUTH_SIGNING_PRIVATE_KEY AUTH_EXTRA_PUBLIC_KEYS -AUTH_NEXT_PRIVATE_KEY' \
        'd["AUTH_SIGNING_PRIVATE_KEY"] = d.pop("AUTH_NEXT_PRIVATE_KEY")
d["AUTH_EXTRA_PUBLIC_KEYS"] = f("old.pub")'
      upload
      restart_service
      ;;
    2:switched) restart_service ;;
    3:switched)
      check_old_key_expired
      edit 'AUTH_EXTRA_PUBLIC_KEYS' 'd["AUTH_EXTRA_PUBLIC_KEYS"] = " "'
      upload
      restart_service
      ;;
    3:idle)
      log "密钥里已经没有旧公钥，只重启服务"
      restart_service
      ;;
    *) die "现在的状态是 ${state}（idle=没在更换，prepared=做完 ①，switched=做完 ②），不能做第 ${step} 步" ;;
  esac
}

# 私钥泄露：不保留旧公钥，现有访问令牌立刻失效
signing_leaked() {
  NEXT="重跑 infra/secrets.sh signing-leaked（会再换一把新私钥后重启）"
  read_secret
  gen_key new.pem
  edit 'AUTH_SIGNING_PRIVATE_KEY AUTH_EXTRA_PUBLIC_KEYS -AUTH_NEXT_PRIVATE_KEY' \
    'd["AUTH_SIGNING_PRIVATE_KEY"] = f("new.pem")
d["AUTH_EXTRA_PUBLIC_KEYS"] = " "
d.pop("AUTH_NEXT_PRIVATE_KEY", None)'
  upload
  restart_service
}

code_hmac() {
  NEXT="重跑 infra/secrets.sh code-hmac（会再换一次值后重启）"
  read_secret
  gen_hex new
  edit 'AUTH_CODE_HMAC_SECRET' 'd["AUTH_CODE_HMAC_SECRET"] = f("new")'
  upload
  restart_service
}

# 验证器密钥的加密密钥。只在缺的时候补：换掉它会让已开启账号的验证码全部失效。
# 不重启服务：下一次发布时任务才读它
totp_key() {
  local state
  read_secret
  # 和登录服务一样先去首尾空白再校验
  state="$(py 'import re
if "AUTH_TOTP_KEY" not in d:
    print("missing")
else:
    print("present" if re.fullmatch("[0-9a-fA-F]{64}", str(d["AUTH_TOTP_KEY"]).strip()) else "invalid")')" ||
    die "读不懂密钥 ${SECRET} 的内容"
  case "$state" in
    present)
      log "AUTH_TOTP_KEY 已经存在，保持原值"
      return 0
      ;;
    missing) ;;
    *) die "密钥 ${SECRET} 里的 AUTH_TOTP_KEY 是空的或不是 64 位十六进制，没有覆盖。登录服务带着它起不来，先手工查清" ;;
  esac
  gen_hex new
  edit 'AUTH_TOTP_KEY' 'd["AUTH_TOTP_KEY"] = f("new")'
  upload
}

main() {
  case "$# ${1:-} ${2:-}" in
    "1 init " | "1 signing-leaked " | "1 code-hmac " | "1 totp-key ") ;;
    "2 origin "[123] | "2 signing "[123]) ;;
    *) usage ;;
  esac
  require_cmd aws openssl python3

  umask 077
  DIR="$(mktemp -d "${TMPDIR:-/tmp}/secrets.XXXXXX")" || die "建不了临时目录"
  trap 'rm -rf "$DIR"' EXIT
  trap 'exit 130' HUP INT TERM

  case "$1" in
    init) init ;;
    origin) origin "$2" ;;
    signing) signing "$2" ;;
    signing-leaked) signing_leaked ;;
    code-hmac) code_hmac ;;
    totp-key) totp_key ;;
  esac
}

main "$@"
