# Verification: add-curryxu-com-deployment

## Implementation Evidence

### 结论

- Task 1–10 的代码与手册已提交，逐个 Task 评审通过；整分支终审一轮修复后复审通过。
- **全量检查 `make check`：还没通过。** 唯一一次 GitHub 结果（提交 `7d292d9`）：`check`、`e2e` 通过，`security` 未通过（见下）。之后的 `dcbbd8e`、`2f830e1` 及本文件的提交还没有 GitHub 结果。`make check` 从未在本机跑过。
- 没有运行过任何改 AWS 的命令；基础设施脚本只在假命令下运行。没有实际部署。

### 各 Task 的提交

| Task | 内容 | 提交 |
|---|---|---|
| 1 | 目录骨架、测试框架、离线门禁 | `f293fca` `10dd02b` |
| 2 | `base` 栈、告警与预算 | `fa04b10` `90973b9` `be78116` `72d154f` |
| 3 | 密钥生成与分步更换 | `0411dfc` `1ebf1c8` |
| 4 | `edge` 栈 | `fd97195` `edf39c7` |
| 5 | 两套发布与回滚 | `f2643d4` `b386dd6` |
| 6 | `ci` 栈、手动发布工作流、线上检查 | `4ed98e9` `4aa2273`；权限 `b2d51f6` `e3b0b10` `ba7c181` |
| 7 | 切换、回退、删除旧资源 | `9100294` `86fa219` |
| 8 | 上线与运维手册 | `8eef2e8` `bb25908` `d1c3031` `9e75671` |
| 9 | 静态页路径改写函数 | `befe024` |
| 10 | 登录服务镜像主机名覆盖检查 | `dff2d84` |
| 终审 | 终审发现与 gitleaks 放行 | `dcbbd8e` |
| — | 测试名标出 Scenario | `2f830e1` |

合入 `origin/main`：`c3518ae`；基线版本号与归档路径：`02428b1`。

### 本机检查（2026-12-26，在 `2f830e1` 上，工作区无代码改动）

| 命令 | 结果 |
|---|---|
| `make infra-check` | 退出 0。模板与工作流断言 91 个（跳过 1）；脚本测试 254 通过、0 失败、1544 条断言；cfn-lint、`bash -n`、shellcheck、actionlint 1.7.12、登录服务镜像主机名检查通过 |
| `openspec validate add-curryxu-com-deployment --strict` | 通过 |
| `docker run --rm --network none -v "$PWD":/src:ro -w /src python:3.14-slim bash infra/tests/run.sh` | 退出 0。254 通过、0 失败、1544 条断言（Linux aarch64、bash 5.2；脚本在此之后只改过用例名，见 `2f830e1`） |

没覆盖：Linux x86_64 上的脚本测试（`ci.yml` 跑的机器）由 `7d292d9` 的 `check` 覆盖了当时的版本。本机镜像检查用的是已有的 `curryxu-auth:local`，不会自动重建。

### GitHub 检查（`7d292d9`，草稿 PR 16，协调者 2026-12-26 告知，本会话没有直接查看）

运行：<https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51810989135>

`security` 未通过：gitleaks 历史扫描报 1 条 `private-key`，是误报——提交 `0411dfc` 的 `infra/tests/secrets_test.sh` 里比对 PEM 起始标记的代码，没有密钥正文。`dcbbd8e` 在 `.gitleaks.toml` 加了限定到该文件、该比较代码的放行。本机用 `zricethezav/gitleaks:v8.30.1`（`--network none`，临时克隆，命令同 `ci.yml`）验证：放行后无命中；临时生成的私钥放进同一文件仍然报出；临时克隆与密钥已删除。

### `infra/iam/` 与 design D16 两段 JSON（2026-12-25，Task 8）

一次性命令：取 design.md 里的两个 `json` 代码块，与 `infra/iam/` 两个文件分别 `json.loads` 后比较，并数非空白字符。

| 策略 | 解析后相等 | 文件非空白字符 | design 代码块非空白字符（上限 6144） |
|---|---|---|---|
| `curryxu-com-boundary` | True | 3440 | 3440 |
| `curryxu-com-deploy` | True | 6062 | 6062 |

### Scenario 与测试

| Requirement / Scenario | tests (file::name) | 只能线上确认的部分 |
|---|---|---|
| 静态页面经 HTTPS 提供 / 打开页面 | test_edge.py::test_page_response_headers_match_headers_json | 两个地址实际返回 200、五个安全头实际下发（smoke.sh）。/login 到页面文件的改写逻辑不在本次标注的测试里（infra 只比对内联代码与 apps/home/edge 源文件一致） |
| 静态页面经 HTTPS 提供 / TLS 版本 | test_edge.py::test_https_redirect_and_tls；test_edge.py::test_api_origin_https_only_with_origin_secret | 线上分发配置与模板一致、实际 TLS 握手 |
| 静态页面经 HTTPS 提供 / 明文、不存在的地址与直接读桶 | test_edge.py::test_https_redirect_and_tls、test_private_bucket、test_policy_only_two_grants_to_cloudfront_of_this_distribution、test_list_limited_to_site_prefix_without_breaking_404、test_no_error_pages_and_no_default_root_object；smoke_test.sh::404 页缺头也算失败、301 指到别处判失败并打印实际值 | 实际的 301、404；直接访问 S3 地址得 403（smoke.sh 不查这一项，需手工确认） |
| 接口与页面同源且只经 CDN / 经 CDN 访问接口 | test_edge.py::test_api_behavior_uncached_forwards_everything、test_api_function_rewrites_origin_host；smoke_test.sh::接口被缓存判失败 | 实际 200、公钥带 kid、x-cache 未命中、CloudFront 函数运行时改写源站与 Host |
| 接口与页面同源且只经 CDN / 绕过 CDN | test_base.py::test_bypass_cdn_110_requires_host_and_origin_secret、test_bypass_cdn_111_is_host_only_fixed_403；smoke_test.sh::直连得 200 判失败 | 直连负载均衡实际返回 403、不含公钥 |
| 接口与页面同源且只经 CDN / 伪造来源地址 | smoke_test.sh::第 11 次得 401 判失败、第 10 次就被限流判失败 | 整条行为。这两个用例只证明线上检查能发现不符，不证明限流按真实来源地址计数（取决于登录服务与 CloudFront、ALB 追加 X-Forwarded-For），须上线跑 smoke.sh |
| 不影响秘书与博客 / 首次部署后 | base_test.sh::不影响秘书与博客 / 首次部署后（多个用例） | 真实监听器部署前后比对、两个健康检查实际 200 |
| 不影响秘书与博客 / 优先级已被占用 | base_test.sh::不影响秘书与博客 / 优先级已被占用（110、111、栈存在但规则不是它的） | 真实监听器的返回格式是否与测试假数据一致 |
| 只有 owner 手动从 main 能发布 / 合并不发布 | test_workflow.py::test_merge_does_not_release | 合并后线上页面确实不变 |
| 只有 owner 手动从 main 能发布 / 其他分支或提交号不符 | ci_test.sh::其他分支或提交号不符（功能分支、不是分支、版本不是 HEAD） | GitHub 上流程实际失败；AWS 拒绝非 main 分支取凭证（信任策略由 test_ci.py::test_only_main_branch_of_this_repository 断言） |
| 登录服务发布失败保留旧版本 / 迁移失败 | release_auth_test.sh::迁移失败（退出码 1、None）时不部署 app | 真实迁移任务失败后服务仍是原版本 |
| 登录服务发布失败保留旧版本 / 新版本起不来 | release_auth_test.sh::新版本起不来：主部署是旧任务定义；test_app.py::test_service | ECS 断路器实际回滚；期间 jwks 无非 200 |
| 静态发布不使旧页面失效 / 发布前打开的页面 | release_web_test.sh::发布静态页的顺序与缓存头；smoke_test.sh::入口可长期缓存、资源不带 immutable 判失败 | 旧资源实际仍返回 200 |
| 静态发布不使旧页面失效 / 发布后打开 | 同上两个用例 | 缓存失效生效、返回新入口和 no-cache |
| 可回滚到以前的版本 / 回滚静态页 | release_web_test.sh::回滚静态页 | 首页实际为上一版本、引用资源 200 |
| 可回滚到以前的版本 / 版本不存在 | release_web_test.sh::版本不存在时没有任何写调用；release_auth_test.sh::rollback-auth 版本不存在时不部署 | GitHub 上流程实际失败 |
| 密钥可更换且不外泄 / 首次生成 | secrets_test.sh::密钥可更换且不外泄 / 首次生成 | Secrets Manager 中实际创建与保持原值 |
| 密钥可更换且不外泄 / 更换回源密钥 | secrets_test.sh::更换回源密钥 ①②③ 各用例；base_test.sh::更换回源密钥：ALT 是否不同 | 切换期间接口请求实际没有 403 |
| 本机部署身份不能提权 / 不带边界建角色 | test_readme.py::test_cannot_create_role_without_boundary | AWS 实际返回 AccessDenied |
| 本机部署身份不能提权 / 带边界的角色写了更大的权限 | test_readme.py::test_boundary_caps_wider_role_policy | 越界动作（如创建 IAM 用户）实际被拒 |
| 切换可验证可回退 / 切换前预检 | smoke_test.sh::预检模式不发直连与明文请求；test_edge.py::test_alias_only_when_attach_domain | 新分发默认域名上检查实际通过、curryxu.com 仍是旧站 |
| 切换可验证可回退 / 切回 | cutover_test.sh::old：根域名还指旧分发时只移别名并把栈改回 false、old：根域名已指新分发时先改回 DNS | 别名实际移回、curryxu.com 返回旧站 |
| 删除旧资源前检查 / DNS 还指向旧分发 | cleanup_test.sh::DNS 还指向旧分发（A、AAAA） | 对真实记录的查询结果 |
| 删除旧资源前检查 / 条件满足 | cleanup_test.sh::条件满足：列出旧资源与请求数，不写任何东西 | 真实旧资源清单 |
| 线上检查在 GitHub Actions 里运行 / 全部通过 | smoke_test.sh::全部通过（工作流不带凭证见 test_workflow.py::test_no_environment_and_credentials_only_for_release_and_rollback） | 在 GitHub Actions 里对健康线上环境跑通 |
| 线上检查在 GitHub Actions 里运行 / 响应头缺失 | smoke_test.sh::响应头缺失 | 无实质部分 |
| 故障告警发给 owner / 服务没有健康实例 | test_base.py::test_no_healthy_instance、test_five_alarms_notify_alert_topic | 指标实际进入报警、邮件送达 |
| 故障告警发给 owner / 注销通知送不到 | test_base.py::test_account_event_stuck、test_five_alarms_notify_alert_topic | 日志过滤器匹配真实日志、1 小时内报警、邮件送达 |

### 只能上线后确认

- 上表第三列。
- 两份权限策略是否够用（只做过 `ValidatePolicy` 语法检查，没有试部署）。
- CloudFront 移别名在源分发启用时的实际表现、根域名记录导入栈的资源标识、S3 对不存在文件返回 404、CloudFront 函数的语法与中文内容。
- 手册里的预检、建库、紧急恢复步骤没有实跑过。
- 空的 `AUTH_EXTRA_PUBLIC_KEYS` 能否被 Fargate 接受；被拒时需要改代码（手册已写明）。
- 首次发布会是 `make check` 第一次在 GitHub 的 arm 机器上运行。
- 上线前提：主页构建产物对真实登录服务联调过重新同意协议与注销账号（协调者安排）。

### 实施阶段的基线自查（正式的 Baseline Compliance 由 verify 会话做）

| 基线要求 | 情况 |
|---|---|
| arch §1 IaC 用 CloudFormation + bash、幂等；Region | 符合。目录 `infra/`（design D1 已批准的偏离） |
| arch §2 绿灯 = `make check`；测试不访问真实资源 | `infra-check` 已并入 `make check`；**全量还没通过**。测试用假命令与假凭证 |
| arch §4 密钥不进代码与镜像、外部调用有超时、依赖锁版本 | 符合（评审核对过） |
| arch §5 每个 Scenario 有按名对应的自动化测试 | 见上表；「伪造来源地址」的离线用例只证明线上检查能发现不符 |
| arch §7 最小权限、OIDC、S3 私有 | 符合 design D16；与 owner 批准版相比新增的权限见 D16 对照表，经协调者同意、**不是 owner 批准** |
| arch §9 排除目录 | 本 change 没有新增扫描配置 |
| prod / design 基线 | 本 change 不改页面与产品行为 |

### 遗留小项（不阻塞，未修）

- 测试框架：自检依赖被测的失败函数；未闭合的 heredoc 或顶层 `return` 会跳过用例；「找不到命令」只认英文。
- `base.sh`：部署失败后没有健康检查结果行。`secrets.sh`：多次更换交错的理论情形；取栈输出失败时没有下一步提示。
- 发布脚本：不比对标签与检出（由工作流的版本检查覆盖）；迁移任务没起来时不打印原因；`prepare_stack` 的失败状态未经 app 栈测试。
- `check-auth-listen.sh` 丢弃健康检查命令的错误输出；单独跑 `infra-check` 可能用到旧镜像。
- 手册「首次发布后查 ECR 条目数」的说法假定此前没有推过镜像。
