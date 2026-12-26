# Verification: fix-api-origin-certificate-name

改法已在线上临时地址（新分发的默认域名）验证有效，见「线上验证」。域名 curryxu.com 尚未挂上，限流未测。

## Implementation Evidence

时间：2026-12-26 09:11 +0800；代码 commit：f5a3cac；执行者：单个 worker（design.md D3）。

| 命令 | 结果摘要 |
|---|---|
| `uv run --with pyyaml==6.0.5 python -m unittest discover -s infra/tests -p 'test_edge.py'`（改模板前，RED） | 20 项，失败 1：`test_api_function_rewrites_origin_host` 报 `"sni: 'curryxu.com'" not found` |
| `make infra-check` | 退出码 0；脚本测试通过 250、失败 0；主机名覆盖检查通过（用本机已有的 `curryxu-auth:local`，没有重新构建）；actionlint 未安装，跳过 |
| `openspec validate --all --strict` | 10 passed, 0 failed |
| `.sdd/scripts/check.sh` | 16 passed, 0 failed；规格校验全部通过 |

实施时没有运行：`make check`（后由 GitHub 通过，见「OpenSpec Verify」）；任何访问或修改 AWS、GitHub 的命令。

| Scenario | 测试 | 状态 |
|---|---|---|
| 接口与页面同源且只经 CDN / 经 CDN 访问接口 | `infra/tests/test_edge.py::test_api_function_rewrites_origin_host` | 模板层面通过；线上在默认域名上验证通过 |

基线自检：只改 `infra/` 与本 change 目录；回源协议与 TLS 版本未改；测试不访问 AWS。

文档核对：AWS「Helper methods for origin modification」（2026-12-26 读取）中 `sni`、`allowedCertificateNames`、「没写的设置沿用源站配置」与任务指令一致。

## 线上验证

来源：上线会话执行、协调者转述（本 change 的 verify 会话没有调用 AWS，未独立复核）。时间：2026-12-26 09:25 到 09:26。部署 56d3195 的 `edge` 栈，不挂域名，默认域名 `d1jd8ur3v3bhtn.cloudfront.net`。

- 变更预览里只有函数 `curryxu-com-api-origin` 的代码改动；分发因引用该函数连带列出，没有替换。
- `/api/auth/jwks.json` 200 且有公钥；`/api/legal/version` 200；`/api/auth/session` 200 `anonymous`；不存在的账号登录 401；不带 `Origin` 的续期 403。修复前这几项都是 502。
- 登录服务目标组收到 5 个请求，正好对应上面 5 项；同一分钟没有 TLS 握手失败的数据点。
- 结论：原因在 SNI 和证书名这一处。`sni` 与 `allowedCertificateNames` 一起加的，没有分别验证是哪一个起作用。限流没测，留给正式发布。

## OpenSpec Verify

时间：2026-12-26 09:28 +0800；commit：56d3195；新上下文：是（执行者没有参与实施）。

| 维度 | 结果 |
|---|---|
| Completeness | 任务 3/3；`skip_specs: true`，需求覆盖不适用 |
| Correctness | 需求与场景映射不适用（无 delta spec）；现有场景「经 CDN 访问接口」有模板断言和线上结果支持 |
| Coherence | 遵循 D1（三项取值均为 `curryxu.com`，未写 `customHeaders`）、D2、D3、D4；代码写法与现有模板和测试一致 |

核对与证据：

| 命令 | 结果摘要 |
|---|---|
| 把 `edge.yaml` 那一行改回只有 `hostHeader` 的旧写法，跑 `test_edge.py` | 20 项，失败 1：`test_api_function_rewrites_origin_host` 报 `"sni: 'curryxu.com'" not found` |
| `git checkout -- infra/cfn/edge.yaml` 后 `git diff --quiet 56d3195 -- infra`，再跑 `test_edge.py` | 与 56d3195 无差异；20 项通过 |
| `gh run view 51875819206`（只读） | `ci`，headSha 56d3195，`check`（跑 `make check`）、`e2e`、`security` 全部 success |

- CRITICAL：0 条。
- WARNING：0 条。
- SUGGESTION：1 条。场景写的是 `https://curryxu.com/api/...`，目前只在默认域名上验证过；正式发布挂上域名后再请求一次，限流一并测。处理：留给正式发布，不阻塞归档。

结论：没有 CRITICAL 和 WARNING，可以归档。

## Baseline Compliance

核对时间与 commit 同上。

| 基线条款 | 结果 |
|---|---|
| arch.md §1 基础设施即代码 | 符合：只改 `infra/cfn/edge.yaml`、模板断言和 README |
| arch.md §2 绿灯 = `make check` | 符合：GitHub 在 56d3195 上通过。design.md 原记的「待批准偏离」已不成立 |
| arch.md §2 测试不访问真实 AWS | 符合：离线模板断言 |
| arch.md §7 全程 HTTPS | 符合：回源仍是 `https-only`、TLSv1.2 |
| design.md（界面规范） | 不适用：没有界面改动 |

## G2

owner 2026-12-26 在待办里同意：由协调者推送、开 PR，临时地址验证和检查都通过后合并。
