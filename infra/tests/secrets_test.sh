# shellcheck shell=bash
# 由 run.sh source。base.sh、edge.sh 用只记一行日志的假脚本顶替。

_SEC_SH="$INFRA_DIR/secrets.sh"
_SEC="$_RUN_DIR/secrets"
mkdir "$_SEC"
for _n in base edge; do
  {
    printf 'echo %s.sh >>"$FAKE_LOG"\n' "$_n"
    # 部署要等很久，这期间不该有读出来的密钥躺在磁盘上
    printf 'for f in "$TMPDIR"/secrets.*/*; do [ ! -f "$f" ] || echo plaintext-on-disk >>"$FAKE_LOG"; done\n'
    printf 'exit "${FAKE_%s_RC:-0}"\n' "$_n"
  } >"$_SEC/$_n.sh"
done
# 只给要查「等服务稳定时磁盘上有没有明文」的用例用：查完转给原来的假 aws
mkdir "$_SEC/bin"
{
  printf '#!/bin/bash\n'
  printf 'case "$*" in *"wait services-stable"*) for f in "$TMPDIR"/secrets.*/*; do [ ! -f "$f" ] || echo plaintext-on-disk >>"$FAKE_LOG"; done ;; esac\n'
  printf 'exec "%s/fakes/aws" "$@"\n' "$TESTS_DIR"
} >"$_SEC/bin/aws"
chmod +x "$_SEC/bin/aws"

# 旧、新两把真私钥，和各个步骤状态下的密钥 JSON；整个文件只建一次
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$_SEC/old.pem" 2>/dev/null
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$_SEC/next.pem" 2>/dev/null
openssl pkey -in "$_SEC/old.pem" -pubout -out "$_SEC/old.pub"
openssl pkey -in "$_SEC/next.pem" -pubout -out "$_SEC/next.pub"
python3 -I - "$_SEC" <<'PY'
import datetime, json, sys
d = sys.argv[1]
read = lambda n: open(d + "/" + n).read().strip()
old, new = "1" * 64, "2" * 64
base = {"AUTH_SIGNING_PRIVATE_KEY": read("old.pem"), "AUTH_EXTRA_PUBLIC_KEYS": " ",
        "AUTH_CODE_HMAC_SECRET": "3" * 64, "AUTH_ORIGIN_SECRETS": old,
        "ORIGIN_SEND": old, "ORIGIN_ALT": old}
states = {
    "idle": {},
    "added": {"ORIGIN_ALT": new, "AUTH_ORIGIN_SECRETS": old + "," + new},
    "swapped": {"ORIGIN_SEND": new, "AUTH_ORIGIN_SECRETS": old + "," + new},
    "prepared": {"AUTH_EXTRA_PUBLIC_KEYS": read("next.pub"), "AUTH_NEXT_PRIVATE_KEY": read("next.pem")},
    "switched": {"AUTH_SIGNING_PRIVATE_KEY": read("next.pem"), "AUTH_EXTRA_PUBLIC_KEYS": read("old.pub")},
}
# 长时间等待期间别的终端改过密钥：步骤状态没变，但无关的值变了
for name in ("added", "swapped", "prepared"):
    other = {"AUTH_CODE_HMAC_SECRET": "4" * 64}
    if name != "prepared":
        other["AUTH_SIGNING_PRIVATE_KEY"] = read("next.pem")
    states[name + "_other"] = dict(states[name], **other)
states["totp"] = {"AUTH_TOTP_KEY": "5" * 64}
states["totp_upper"] = {"AUTH_TOTP_KEY": "A" * 64}
states["totp_empty"] = {"AUTH_TOTP_KEY": ""}
states["totp_short"] = {"AUTH_TOTP_KEY": "5" * 63}
states["totp_nothex"] = {"AUTH_TOTP_KEY": "z" * 64}
# 写坏的 next.json：丢了键、别的值变了、该改的键没了、多了键、半截
states["bad_lost"] = {}
states["bad_altered"] = {"ORIGIN_SEND": new}
states["bad_target"] = {}
states["bad_extra"] = {"EXTRA": "x"}
for name, change in states.items():
    value = dict(base, **change)
    if name == "bad_lost":
        del value["AUTH_SIGNING_PRIVATE_KEY"]
    if name == "bad_target":
        del value["AUTH_CODE_HMAC_SECRET"]
    json.dump(value, open(f"{d}/{name}.json", "w"))
open(f"{d}/bad_half.json", "w").write('{"AUTH_SIGNING_PRIVATE_KEY": "')
# 「不够 930 秒」的时间留足余量：整个文件在慢机器上要跑几分钟
now = datetime.datetime.now(datetime.timezone.utc)
for name, ago in (("t2000", 2000), ("t1500", 1500), ("t1000", 1000), ("t600", 600)):
    open(f"{d}/{name}", "w").write((now - datetime.timedelta(seconds=ago)).isoformat())
PY

# 参数：状态名
_sec_state() {
  _slurp "$_SEC/$1.json"
  set_resp 'aws secretsmanager get-secret-value --secret-id curryxu-com/auth' "$_DATA"
}

# 参数：状态名。追加为下一次读到的内容
_sec_then() {
  _slurp "$_SEC/$1.json"
  add_resp 'aws secretsmanager get-secret-value --secret-id curryxu-com/auth' "$_DATA"
}

# 服务当前部署：发起时间、最后更新时间（文件名）
_sec_deployment() {
  local created updated
  _slurp "$_SEC/$1"
  created="$_DATA"
  _slurp "$_SEC/$2"
  updated="$_DATA"
  set_resp 'aws ecs describe-services*rolloutState*' "ecs-svc/2	COMPLETED	$created	$updated"
}

_sec_version_date() {
  _slurp "$_SEC/$1"
  set_resp 'aws secretsmanager list-secret-version-ids --secret-id curryxu-com/auth' "$_DATA"
}

_sec_responses() {
  set_resp 'aws secretsmanager put-secret-value --secret-id curryxu-com/auth' '{}'
  set_resp 'aws ecs describe-services*serviceName*' curryxu-com-auth
  set_resp 'aws ecs update-service --cluster mysecretary --service curryxu-com-auth --force-new-deployment' ecs-svc/2
  set_resp 'aws ecs wait services-stable --cluster mysecretary --services curryxu-com-auth' ''
  _sec_deployment t600 t600
  set_resp 'aws cloudformation describe-stacks --stack-name curryxu-com-edge*DistributionId*' E123EDGE
  set_resp 'aws cloudfront wait distribution-deployed --id E123EDGE' ''
}

_sec_begin() {
  begin_case "$1"
  fixture secrets _sec_responses
  [ -z "${2:-}" ] || _sec_state "$2"
}

_sec_run() {
  run_cmd env BASE_SH="$_SEC/base.sh" EDGE_SH="$_SEC/edge.sh" \
    SECRETS_POLL_SECONDS=0 SECRETS_POLL_TRIES=3 bash "$_SEC_SH" "$@"
}

# 参数：python 表达式。d 是最后一次上传的 JSON，r(名) 读夹具文件
_sec_uploaded() {
  local f last=""
  for f in "$FAKE_FILES"/*-next.json; do
    [ ! -f "$f" ] || last="$f"
  done
  if [ -z "$last" ]; then
    _fail "没有上传密钥"
    return 0
  fi
  python3 -I -c '
import json, re, sys
d = json.load(open(sys.argv[1]))
r = lambda n: open(sys.argv[2] + "/" + n).read().strip()
hex64 = lambda v: re.fullmatch("[0-9a-f]{64}", v) is not None
old, new = "1" * 64, "2" * 64
sys.exit(0 if eval(sys.argv[3]) else 1)
' "$last" "$_SEC" "$1" || _fail "上传的 JSON 不满足：$1"
}

# 上传的任何值都不能出现在输出和调用日志里
_sec_no_leak() {
  local f value
  _slurp "$FAKE_LOG"
  local seen="$OUT$_DATA"
  assert_output_lacks "$seen" 'PRIVATE KEY'
  for f in "$FAKE_FILES"/*-next.json; do
    [ -f "$f" ] || continue
    while IFS= read -r value; do
      assert_output_lacks "$seen" "$value"
    done < <(python3 -I -c '
import json, sys
for v in json.load(open(sys.argv[1])).values():
    for line in v.replace(",", "\n").splitlines():
        if line.strip() and not line.startswith("-----"):
            print(line)
' "$f")
  done
}

# 假 python3：只对写 next.json 的那次动手脚。
# FAKE_NEXT_LIMIT：限制文件大小，让写入中途失败；FAKE_NEXT_FILE：写完后换成这个文件
mkdir "$_SEC/py"
{
  printf '#!/bin/bash\n'
  printf 'real="%s"\n' "$(command -v python3)"
  cat <<'SH'
case "${5:-}" in *json.dump*) ;; *) exec "$real" "$@" ;; esac
[ -z "${FAKE_NEXT_LIMIT:-}" ] || ulimit -f 1
"$real" "$@" || exit
[ -z "${FAKE_NEXT_FILE:-}" ] || cp "$FAKE_NEXT_FILE" "$4/next.json"
SH
} >"$_SEC/py/python3"
chmod +x "$_SEC/py/python3"

_PUT='aws secretsmanager put-secret-value'
_RESTART='aws ecs update-service'
_STABLE='aws ecs wait services-stable'
_DEPLOYED='aws cloudfront wait distribution-deployed'

# ---------------------------------------------------------------- init

_sec_begin "密钥可更换且不外泄 / 首次生成"
set_resp 'aws secretsmanager describe-secret --secret-id curryxu-com/auth' \
  'An error occurred (ResourceNotFoundException)' 254
add_resp 'aws secretsmanager describe-secret --secret-id curryxu-com/auth' arn:secret:curryxu-com/auth-x
set_resp 'aws secretsmanager create-secret --name curryxu-com/auth' '{}'
_sec_run init
assert_exit "$RC" 0
assert_called '--secret-string file://'
assert_called '--tags Key=Project,Value=curryxu-com'
_sec_uploaded 'sorted(d) == sorted(["AUTH_SIGNING_PRIVATE_KEY","AUTH_EXTRA_PUBLIC_KEYS","AUTH_CODE_HMAC_SECRET","AUTH_ORIGIN_SECRETS","ORIGIN_SEND","ORIGIN_ALT","AUTH_TOTP_KEY"])'
_sec_uploaded 'd["AUTH_SIGNING_PRIVATE_KEY"].startswith("-----BEGIN PRIVATE KEY-----") and d["AUTH_EXTRA_PUBLIC_KEYS"] == " " and hex64(d["AUTH_CODE_HMAC_SECRET"]) and hex64(d["ORIGIN_SEND"]) and d["ORIGIN_SEND"] == d["ORIGIN_ALT"] == d["AUTH_ORIGIN_SECRETS"] != d["AUTH_CODE_HMAC_SECRET"] and hex64(d["AUTH_TOTP_KEY"]) and d["AUTH_TOTP_KEY"] not in (d["AUTH_CODE_HMAC_SECRET"], d["ORIGIN_SEND"])'
_sec_no_leak
_sec_run init
assert_exit "$RC" 0
_sec_no_leak
_sec_count=0
while IFS= read -r _line; do
  case "$_line" in *'create-secret'*) _sec_count=$((_sec_count + 1)) ;; esac
done <"$FAKE_LOG"
[ "$_sec_count" -eq 1 ] || _fail "create-secret 调了 $_sec_count 次"
assert_not_called "$_PUT"
end_case

_sec_begin "init：查密钥因其他原因失败时不创建"
set_resp 'aws secretsmanager describe-secret --secret-id curryxu-com/auth' 'An error occurred (AccessDeniedException)' 254
_sec_run init
assert_exit "$RC" 1
assert_contains "$OUT" AccessDeniedException
assert_not_called 'create-secret'
end_case

_sec_begin "上传失败时不留临时文件" idle
set_resp "$_PUT --secret-id curryxu-com/auth" 'An error occurred (InternalServiceError)' 1
_sec_run code-hmac
assert_exit "$RC" 1
[ -z "$(ls -A "$TMPDIR")" ] || _fail "TMPDIR 不为空"
assert_not_called "$_RESTART"
_sec_no_leak
end_case

# ---------------------------------------------------------------- 写坏的内容不上传

_sec_begin "写 next.json 中途失败：非零退出，不上传半截内容" idle
run_cmd env PATH="$_SEC/py:$PATH" FAKE_NEXT_LIMIT=1 BASE_SH="$_SEC/base.sh" EDGE_SH="$_SEC/edge.sh" bash "$_SEC_SH" code-hmac
assert_exit "$RC" 1
assert_not_called "$_PUT"
assert_not_called "$_RESTART"
[ -z "$(ls -A "$TMPDIR")" ] || _fail "TMPDIR 不为空"
_sec_no_leak
end_case

for _bad in bad_lost bad_altered bad_target bad_extra bad_half; do
  _sec_begin "上传前回读核对：${_bad} 时不上传" idle
  run_cmd env PATH="$_SEC/py:$PATH" FAKE_NEXT_FILE="$_SEC/$_bad.json" BASE_SH="$_SEC/base.sh" EDGE_SH="$_SEC/edge.sh" bash "$_SEC_SH" code-hmac
  assert_exit "$RC" 1
  assert_contains "$OUT" '没有上传'
  assert_not_called "$_PUT"
  assert_not_called "$_RESTART"
  assert_output_lacks "$OUT" 3333333333333333
  end_case
done

_sec_begin "上传前回读核对：signing 2 该删的键还在时不上传" prepared
run_cmd env PATH="$_SEC/py:$PATH" FAKE_NEXT_FILE="$_SEC/prepared.json" BASE_SH="$_SEC/base.sh" EDGE_SH="$_SEC/edge.sh" bash "$_SEC_SH" signing 2
assert_exit "$RC" 1
assert_contains "$OUT" '没有上传'
assert_not_called "$_PUT"
end_case

# ---------------------------------------------------------------- 回源密钥

_sec_begin "密钥可更换且不外泄 / 更换回源密钥 ①" idle
_sec_run origin 1
assert_exit "$RC" 0
_sec_uploaded 'd["ORIGIN_SEND"] == old and hex64(d["ORIGIN_ALT"]) and d["ORIGIN_ALT"] != old and d["AUTH_ORIGIN_SECRETS"] == old + "," + d["ORIGIN_ALT"]'
_sec_uploaded 'd["AUTH_CODE_HMAC_SECRET"] == "3" * 64 and d["AUTH_SIGNING_PRIVATE_KEY"] == r("old.pem")'
assert_line_order "$_PUT" "$_RESTART" "$_STABLE" base.sh
assert_not_called edge.sh
_sec_no_leak
end_case

_sec_begin "密钥可更换且不外泄 / 更换回源密钥 ②：先确认 ① 生效，再对调" added
_sec_run origin 2
assert_exit "$RC" 0
_sec_uploaded 'd["ORIGIN_SEND"] == new and d["ORIGIN_ALT"] == old and d["AUTH_ORIGIN_SECRETS"] == old + "," + new'
assert_line_order "$_RESTART" base.sh "$_PUT" edge.sh "$_DEPLOYED"
_sec_no_leak
end_case

_sec_begin "更换回源密钥 ②：① 没生效时不对调" added
export FAKE_base_RC=1
_sec_run origin 2
unset FAKE_base_RC
assert_exit "$RC" 1
assert_not_called "$_PUT"
assert_not_called edge.sh
end_case

_sec_begin "更换回源密钥 ②：edge.sh 失败后重跑只部署、不写" swapped
_sec_run origin 2
assert_exit "$RC" 0
assert_line_order edge.sh "$_DEPLOYED"
assert_not_called "$_PUT"
end_case

_sec_begin "密钥可更换且不外泄 / 更换回源密钥 ③" swapped
_sec_run origin 3
assert_exit "$RC" 0
_sec_uploaded 'd["ORIGIN_SEND"] == d["ORIGIN_ALT"] == d["AUTH_ORIGIN_SECRETS"] == new'
assert_line_order edge.sh "$_DEPLOYED" "$_PUT" base.sh "$_RESTART" "$_STABLE"
_sec_no_leak
end_case

_sec_begin "更换回源密钥 ③：分发没部署完时保留旧值" swapped
export FAKE_edge_RC=1
_sec_run origin 3
unset FAKE_edge_RC
assert_exit "$RC" 1
assert_not_called "$_PUT"
end_case

_sec_begin "更换回源密钥 ③：写入后失败可重跑，只应用、不写" idle
_sec_run origin 3
assert_exit "$RC" 0
assert_line_order base.sh "$_RESTART"
assert_not_called "$_PUT"
end_case

# ---------------------------------------------------------------- 签名密钥

_sec_begin "签名密钥 ①：新公钥进 EXTRA，新私钥暂存" idle
_sec_run signing 1
assert_exit "$RC" 0
_sec_uploaded 'd["AUTH_SIGNING_PRIVATE_KEY"] == r("old.pem") and d["AUTH_EXTRA_PUBLIC_KEYS"].startswith("-----BEGIN PUBLIC KEY-----") and d["AUTH_NEXT_PRIVATE_KEY"].startswith("-----BEGIN PRIVATE KEY-----") and d["AUTH_NEXT_PRIVATE_KEY"] != r("old.pem")'
# 公钥与暂存私钥是一对
python3 -I -c '
import json, sys
print(json.load(open(sys.argv[1]))["AUTH_NEXT_PRIVATE_KEY"])' "$FAKE_FILES"/*-next.json >"$CASE_DIR/n.pem"
_sec_uploaded "d['AUTH_EXTRA_PUBLIC_KEYS'] == __import__('subprocess').check_output(['openssl','pkey','-in','$CASE_DIR/n.pem','-pubout']).decode().strip()"
assert_line_order "$_PUT" "$_RESTART" "$_STABLE"
_sec_no_leak
end_case

_sec_begin "签名密钥 ②：私钥换新，旧公钥留在 EXTRA" prepared
_sec_run signing 2
assert_exit "$RC" 0
_sec_uploaded 'd["AUTH_SIGNING_PRIVATE_KEY"] == r("next.pem") and d["AUTH_EXTRA_PUBLIC_KEYS"] == r("old.pub") and "AUTH_NEXT_PRIVATE_KEY" not in d'
assert_line_order "$_RESTART" "$_STABLE" "$_PUT" "$_RESTART" "$_STABLE"
_sec_no_leak
end_case

_sec_begin "签名密钥 ②：写入后重启失败可重跑，只重启" switched
_sec_run signing 2
assert_exit "$RC" 0
assert_called "$_RESTART"
assert_not_called "$_PUT"
end_case

_sec_begin "签名密钥 ③：够 930 秒后删旧公钥" switched
_sec_version_date t2000
_sec_deployment t1500 t1000
_sec_run signing 3
assert_exit "$RC" 0
_sec_uploaded 'd["AUTH_EXTRA_PUBLIC_KEYS"] == " " and d["AUTH_SIGNING_PRIVATE_KEY"] == r("next.pem")'
assert_line_order "$_PUT" "$_RESTART"
end_case

# 版本时间、部署发起时间、部署更新时间、提示
for _row in "t600 t600 t600 930" "t2000 t1500 t600 930" "t1500 t2000 t2000 signing 2"; do
  read -r _v _c _u _msg <<<"$_row"
  _sec_begin "签名密钥 ③ 拒绝：版本 $_v 部署 $_c/$_u" switched
  _sec_version_date "$_v"
  _sec_deployment "$_c" "$_u"
  _sec_run signing 3
  assert_exit "$RC" 1
  assert_contains "$OUT" "$_msg"
  assert_not_called "$_PUT"
  assert_not_called "$_RESTART"
  end_case
done

_sec_begin "signing-leaked：直接换，不留旧公钥" prepared
_sec_run signing-leaked
assert_exit "$RC" 0
_sec_uploaded 'd["AUTH_SIGNING_PRIVATE_KEY"] not in (r("old.pem"), r("next.pem")) and d["AUTH_EXTRA_PUBLIC_KEYS"] == " " and "AUTH_NEXT_PRIVATE_KEY" not in d'
assert_line_order "$_PUT" "$_RESTART"
_sec_no_leak
end_case

_sec_begin "code-hmac：只换验证码密钥" idle
_sec_run code-hmac
assert_exit "$RC" 0
_sec_uploaded 'hex64(d["AUTH_CODE_HMAC_SECRET"]) and d["AUTH_CODE_HMAC_SECRET"] != "3" * 64 and d["ORIGIN_SEND"] == old and d["AUTH_SIGNING_PRIVATE_KEY"] == r("old.pem")'
assert_line_order "$_PUT" "$_RESTART"
_sec_no_leak
end_case

# ---------------------------------------------------------------- 验证器加密密钥

_sec_begin "验证器密钥加密存放 / 部署：totp-key 缺时补 64 位十六进制，其余不动，不重启" idle
_sec_run totp-key
assert_exit "$RC" 0
_sec_uploaded 'hex64(d["AUTH_TOTP_KEY"]) and {k: v for k, v in d.items() if k != "AUTH_TOTP_KEY"} == json.loads(r("idle.json"))'
assert_not_called "$_RESTART"
assert_not_called base.sh
assert_not_called edge.sh
_sec_no_leak
[ -z "$(ls -A "$TMPDIR")" ] || _fail "TMPDIR 不为空"
end_case

_sec_begin "验证器密钥加密存放 / 部署：totp-key 已有时不写" totp
_sec_run totp-key
assert_exit "$RC" 0
assert_not_called "$_PUT"
assert_not_called "$_RESTART"
assert_output_lacks "$OUT" 5555555555555555
[ -z "$(ls -A "$TMPDIR")" ] || _fail "TMPDIR 不为空"
end_case

_sec_begin "验证器密钥加密存放 / 部署：totp-key 大写十六进制算已有" totp_upper
_sec_run totp-key
assert_exit "$RC" 0
assert_contains "$OUT" '已经存在'
assert_not_called "$_PUT"
end_case

for _bad in totp_empty totp_short totp_nothex; do
  _sec_begin "验证器密钥加密存放 / 部署：totp-key 现有值不合格（${_bad}）时非零、不覆盖、不打印" "$_bad"
  _sec_run totp-key
  assert_exit "$RC" 1
  assert_contains "$OUT" '不是 64 位十六进制'
  assert_output_lacks "$OUT" '已经存在'
  assert_output_lacks "$OUT" 55555555
  assert_output_lacks "$OUT" zzzzzzzz
  assert_not_called "$_PUT"
  [ -z "$(ls -A "$TMPDIR")" ] || _fail "TMPDIR 不为空"
  end_case
done

_sec_begin "验证器密钥加密存放 / 部署：totp-key 读不到密钥时不写"
set_resp 'aws secretsmanager get-secret-value --secret-id curryxu-com/auth' 'An error occurred (AccessDeniedException)' 254
_sec_run totp-key
assert_exit "$RC" 1
assert_not_called "$_PUT"
end_case

# ---------------------------------------------------------------- 等待期间的并发改动

# 命令、起始状态、上传的 JSON 应满足的条件
for _row in \
  'origin 2|added|d["AUTH_CODE_HMAC_SECRET"] == "4" * 64 and d["AUTH_SIGNING_PRIVATE_KEY"] == r("next.pem") and d["ORIGIN_SEND"] == new' \
  'origin 3|swapped|d["AUTH_CODE_HMAC_SECRET"] == "4" * 64 and d["AUTH_SIGNING_PRIVATE_KEY"] == r("next.pem") and d["ORIGIN_ALT"] == new' \
  'signing 2|prepared|d["AUTH_CODE_HMAC_SECRET"] == "4" * 64 and d["AUTH_SIGNING_PRIVATE_KEY"] == r("next.pem")'; do
  IFS='|' read -r _cmd _state _expr <<<"$_row"
  _sec_begin "${_cmd}：等待期间别处改过的值保留" "$_state"
  _sec_then "${_state}_other"
  run_cmd env PATH="$_SEC/bin:$PATH" BASE_SH="$_SEC/base.sh" EDGE_SH="$_SEC/edge.sh" bash "$_SEC_SH" $_cmd
  assert_exit "$RC" 0
  _sec_uploaded "$_expr"
  assert_not_called plaintext-on-disk
  end_case

  _sec_begin "${_cmd}：等待期间步骤状态变了就不写" "$_state"
  _sec_then idle
  _sec_run $_cmd
  assert_exit "$RC" 1
  assert_contains "$OUT" "infra/secrets.sh"
  assert_not_called "$_PUT"
  end_case
done

# ---------------------------------------------------------------- 失败后的提示

_sec_begin "origin 1 写入后 base 失败：提示做 origin 2" idle
export FAKE_base_RC=1
_sec_run origin 1
unset FAKE_base_RC
assert_exit "$RC" 1
assert_contains "$OUT" '运行 infra/secrets.sh origin 2'
end_case

# 命令、起始状态、提示
for _row in 'origin 1|idle|运行 infra/secrets.sh origin 2' 'signing 1|idle|运行 infra/secrets.sh signing 2' \
  'signing-leaked|idle|重跑 infra/secrets.sh signing-leaked' 'code-hmac|idle|重跑 infra/secrets.sh code-hmac'; do
  IFS='|' read -r _cmd _state _hint <<<"$_row"
  _sec_begin "${_cmd} 写入后重启失败：提示下一条命令" "$_state"
  set_resp 'aws ecs wait services-stable' 'Waiter ServicesStable failed' 255
  _sec_run $_cmd
  assert_exit "$RC" 1
  assert_contains "$OUT" "$_hint"
  end_case
done

# ---------------------------------------------------------------- 顺序与服务

_STATE_QUERY='aws ecs describe-services*rolloutState*'

# 结果放 $_sec_polls
_sec_count_polls() {
  local line
  _sec_polls=0
  while IFS= read -r line; do
    case "$line" in *rolloutState*) _sec_polls=$((_sec_polls + 1)) ;; esac
  done <"$FAKE_LOG"
}

_sec_begin "重启后仍在 IN_PROGRESS 时再查" idle
set_resp "$_STATE_QUERY" "ecs-svc/2	IN_PROGRESS	x	x"
add_resp "$_STATE_QUERY" "ecs-svc/2	COMPLETED	x	x"
_sec_run origin 1
assert_exit "$RC" 0
assert_called base.sh
end_case

# 部署 id、状态、应查的次数
for _row in "ecs-svc/2 IN_PROGRESS 3" "ecs-svc/2 FAILED 1" "ecs-svc/1 IN_PROGRESS 1"; do
  read -r _id _state _times <<<"$_row"
  _sec_begin "重启没完成时非零：$_id $_state" idle
  set_resp "$_STATE_QUERY" "$_id	$_state	x	x"
  _sec_run origin 1
  assert_exit "$RC" 1
  assert_not_called base.sh
  _sec_count_polls
  [ "$_sec_polls" -eq "$_times" ] || _fail "查了 $_sec_polls 次，应为 $_times"
  end_case
done

for _row in "idle origin 2" "added origin 1" "swapped origin 1" "added origin 3" \
  "idle signing 2" "prepared signing 1" "switched signing 1" "prepared signing 3"; do
  read -r _state _cmd _step <<<"$_row"
  _sec_begin "步骤顺序不对时拒绝且不写：$_state 时做 $_cmd $_step" "$_state"
  _sec_run "$_cmd" "$_step"
  assert_exit "$RC" 1
  assert_not_called "$_PUT"
  assert_not_called "$_RESTART"
  assert_not_called base.sh
  assert_not_called edge.sh
  end_case
done

_sec_begin "服务还不存在时跳过重启" idle
set_resp 'aws ecs describe-services*serviceName*' None
_sec_run origin 1
assert_exit "$RC" 0
assert_called base.sh
assert_not_called "$_RESTART"
end_case

_sec_begin "重启被断路器回滚时非零" idle
set_resp 'aws ecs describe-services*rolloutState*' "ecs-svc/1	COMPLETED	x	x"
_sec_run origin 1
assert_exit "$RC" 1
assert_not_called base.sh
end_case

_sec_begin "参数不对时不调 AWS"
_sec_run origin 4
assert_exit "$RC" 1
assert_not_called aws
end_case
