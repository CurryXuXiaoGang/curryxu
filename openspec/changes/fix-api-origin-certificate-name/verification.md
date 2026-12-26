# Verification: fix-api-origin-certificate-name

**线上还没有验证。** 本文件只证明模板按约定改了、离线检查通过；要等上线会话部署后在临时地址（新分发的默认域名）上试过 `/api/*`，才能证实这个改法解决了 502。

## Implementation Evidence

时间：2026-12-26 09:11 +0800；代码 commit：f5a3cac；执行者：单个 worker（design.md D3）。

| 命令 | 结果摘要 |
|---|---|
| `uv run --with pyyaml==6.0.5 python -m unittest discover -s infra/tests -p 'test_edge.py'`（改模板前，RED） | 20 项，失败 1：`test_api_function_rewrites_origin_host` 报 `"sni: 'curryxu.com'" not found` |
| `make infra-check` | 退出码 0；脚本测试通过 250、失败 0；主机名覆盖检查通过（用本机已有的 `curryxu-auth:local`，没有重新构建）；actionlint 未安装，跳过 |
| `openspec validate --all --strict` | 10 passed, 0 failed |
| `.sdd/scripts/check.sh` | 16 passed, 0 failed；规格校验全部通过 |

没有运行：`make check`（见 design.md Baseline Compliance）；任何访问或修改 AWS、GitHub 的命令。

| Scenario | 测试 | 状态 |
|---|---|---|
| 接口与页面同源且只经 CDN / 经 CDN 访问接口 | `infra/tests/test_edge.py::test_api_function_rewrites_origin_host` | 模板层面通过；线上未验证 |

基线自检：只改 `infra/` 与本 change 目录；回源协议与 TLS 版本未改；测试不访问 AWS。

文档核对：AWS「Helper methods for origin modification」（2026-12-26 读取）中 `sni`、`allowedCertificateNames`、「没写的设置沿用源站配置」与任务指令一致。

## OpenSpec Verify

未运行。

## Baseline Compliance

未做 verify 阶段核对。
