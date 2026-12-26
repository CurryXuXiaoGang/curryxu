#!/usr/bin/env bash
# 登录服务镜像换了容器主机名后，任务定义里的容器健康检查仍要通过。
# Why: ECS 会改掉容器的主机名类变量，只监听内网地址的服务首发就回滚（design D17）。
#
# 用法：check-auth-listen.sh [IMAGE] [-- CMD...]   （默认 curryxu-auth:local；CMD 替换镜像的启动命令）
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
IMAGE=curryxu-auth:local
if [ $# -gt 0 ] && [ "$1" != "--" ]; then
  IMAGE="$1"
  shift
fi
if [ "${1:-}" = "--" ]; then shift; fi

# macOS 没有 timeout 命令
limit() { perl -e 'alarm shift; exec @ARGV or die "exec: $!\n"' "$@"; }

# 镜像不在就失败、不跳过：跳过会让 CI 在没检查时也是绿的
if ! limit 30 docker image inspect "$IMAGE" >/dev/null; then
  echo "错误：读不到镜像 ${IMAGE}。先启动 Docker 并运行 make build（或 docker build -t ${IMAGE} apps/auth）" >&2
  exit 1
fi

# 健康检查命令只以 app.yaml 为准，免得两处写法走样
health=()
while IFS= read -r -d '' arg; do
  health+=("$arg")
done < <(limit 120 uv run --with pyyaml==6.0.5 python -B -c '
import sys
sys.path.insert(0, sys.argv[1])
import cfn
(task,) = [r for r in cfn.load("app.yaml")["Resources"].values() if r["Type"] == "AWS::ECS::TaskDefinition"]
(container,) = task["Properties"]["ContainerDefinitions"]
kind, *command = container["HealthCheck"]["Command"]
assert kind == "CMD", kind
sys.stdout.write("".join(a + "\0" for a in command))
' "$REPO_ROOT/infra/tests")
if [ "${#health[@]}" -eq 0 ]; then
  echo "错误：没能从 infra/cfn/app.yaml 读出健康检查命令" >&2
  exit 1
fi

CONTAINER="curryxu-auth-listen-$$"
trap 'limit 30 docker rm -f "$CONTAINER" >/dev/null 2>&1 || true' EXIT

# 额外公钥给一个空格：线上平时就存这个值，登录服务不去掉空白的话会拒绝启动
# 用默认的 bridge 网络：--network none 下主机名可能解析到回环地址，只听主机名的服务也会通过
limit 60 docker run -d --pull=never --name "$CONTAINER" --hostname ip-10-0-0-1.internal \
  -e APP_ENV=local -e PORT=4000 -e EMAIL_PROVIDER=mock \
  -e AUTH_SITE_ORIGIN=https://curryxu.com \
  -e AUTH_SECRETARY_ORIGIN=https://mysecretary.curryxu.com \
  -e AUTH_BLOG_ORIGIN=https://blog.curryxu.com \
  -e AUTH_EXTRA_PUBLIC_KEYS=' ' \
  "$IMAGE" "$@" >/dev/null

deadline=$((SECONDS + 30))
while [ "$SECONDS" -lt "$deadline" ]; do
  if limit 10 docker exec "$CONTAINER" "${health[@]}" >/dev/null 2>&1; then
    echo "通过 主机名覆盖下的容器健康检查（${IMAGE}）"
    exit 0
  fi
  [ "$(limit 10 docker inspect --format '{{.State.Running}}' "$CONTAINER")" = "true" ] || break
  sleep 1
done

echo "失败 主机名覆盖下的容器健康检查（${IMAGE}）：30 秒内没有通过；容器运行中=$(limit 10 docker inspect --format '{{.State.Running}}' "$CONTAINER")，末尾日志：" >&2
limit 10 docker logs --tail 5 "$CONTAINER" >&2 || true
exit 1
