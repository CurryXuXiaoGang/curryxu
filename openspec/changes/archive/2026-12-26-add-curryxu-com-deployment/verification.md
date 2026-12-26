# Verification: add-curryxu-com-deployment

## Implementation Evidence

### 结论

- Task 1–10 的代码与手册已提交，逐个 Task 评审通过；整分支终审一轮修复后复审通过。
- **全量检查 `make check`：还没通过。** GitHub 上有两次结果：
  - `7d292d9`：`check`、`e2e` 通过，`security` 未通过（见下）。
  - `b5e78bb`（运行 51814712931）：`e2e`、`security` 通过，`check` 未通过——停在 `apps/api` 的 `test_gitleaks_config.py`（放行字面量正上方缺说明注释），没有跑到 `infra-check`。
  - 之后合入 `origin/main` 的 `eb2df31` 和 verify 后的修复提交**还没有在 GitHub 上跑过**。`make check` 从未在本机跑过；修复后本机跑过的命令见末尾「Verify 处理记录」。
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

### 本机检查（2026-12-26，在 `2f830e1` 上，工作区无代码改动；verify 修复后的结果见「Verify 处理记录」）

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
| 不影响秘书与博客 / 首次部署后 | base_test.sh::不影响秘书与博客 / 首次部署后（多个用例；脚本查目标组健康实例，不访问网址） | 真实监听器部署前后比对；两个健康检查实际 200（Actions 里的线上检查与手机） |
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
| 故障告警发给 owner / 服务没有健康实例 | test_base.py::test_no_healthy_instance、test_alarms_notify_alert_topic | 指标实际进入报警、邮件送达 |
| 故障告警发给 owner / 注销通知送不到 | test_base.py::test_account_event_stuck、test_stuck_filter_matches_the_line_auth_really_prints、test_alarms_notify_alert_topic | 日志真的进了日志组、1 小时内报警、邮件送达（手册「第三次授权」有确认步骤） |
| 故障告警发给 owner / 共用数据库快满 | test_base.py::test_shared_database_nearly_full、test_alarms_notify_alert_topic | 告警取到数据点（状态是 OK 而不是 INSUFFICIENT_DATA） |

### 只能上线后确认

- 上表第三列。
- 两份权限策略是否够用（只做过 `ValidatePolicy` 语法检查，没有试部署）。
- CloudFront 移别名在源分发启用时的实际表现、S3 对不存在文件返回 404、CloudFront 函数的语法与中文内容。
- 手册里的预检、紧急恢复步骤没有实跑过。建库第一步（`db-split.sh step1`）已于 2026-12-25 22:48 完成（协调者告知）。
- 首次发布会是 `make check` 第一次在 GitHub 的 arm 机器上运行。

上线前提「主页构建产物对真实登录服务联调过重新同意协议与注销账号」**已完成**：2026-12-25，提交 `2b473f7`，通过，记录在归档的 `add-login-consent-and-deletion/verification.md`「主页与真实登录服务联调」。

### 实施阶段的基线自查（正式的 Baseline Compliance 由 verify 会话做）

| 基线要求 | 情况 |
|---|---|
| arch §1 IaC 用 CloudFormation + bash、幂等；Region | 符合。目录 `infra/`（design D1 已批准的偏离） |
| arch §2 绿灯 = `make check`；测试不访问真实资源 | `infra-check` 已并入 `make check`；**全量还没通过**。测试用假命令与假凭证 |
| arch §4 密钥不进代码与镜像、外部调用有超时、依赖锁版本 | 符合（评审核对过） |
| arch §5 每个 Scenario 有按名对应的自动化测试 | 见上表；「伪造来源地址」的离线用例只证明线上检查能发现不符 |
| arch §7 最小权限、OIDC、S3 私有 | 符合 design D16；与 owner 批准版相比新增的权限见 D16 对照表，已批准（owner 2026-12-26） |
| arch §9 排除目录 | 本 change 没有新增扫描配置 |
| prod / design 基线 | 本 change 不改页面与产品行为 |

### 遗留小项（不阻塞，未修）

- 测试框架：自检依赖被测的失败函数；未闭合的 heredoc 或顶层 `return` 会跳过用例；「找不到命令」只认英文。
- `base.sh`：部署失败后没有健康检查结果行。`secrets.sh`：多次更换交错的理论情形；取栈输出失败时没有下一步提示。
- 发布脚本：不比对标签与检出（由工作流的版本检查覆盖）；迁移任务没起来时不打印原因；`prepare_stack` 的失败状态未经 app 栈测试。
- `check-auth-listen.sh` 丢弃健康检查命令的错误输出；单独跑 `infra-check` 可能用到旧镜像。
- 手册「首次发布后查 ECR 条目数」的说法假定此前没有推过镜像。

## OpenSpec Verify

- 时间：2026-12-26 01:05（+0800）
- 被查提交：`b5e78bb`
- 新上下文：是。没有参与实施；先照 specs 与代码判断，之后才读上面的实施证据。
- 没有运行任何 AWS 命令，没有部署。线上状态类的结论都列在末尾待确认。

### 结论

CRITICAL 2，WARNING 6，SUGGESTION 8。**现在不可合并，也不可上线。**

| 维度 | 情况 |
|---|---|
| Completeness | tasks 15/15 勾选；13 个 Requirement 都找到实现；`openspec validate --strict` 通过。1.2、5.3 的验收条件「`make check` 通过」实际未达成（C2） |
| Correctness | 28 个 Scenario 名称都能在测试里找到；大部分只能离线证明配置或脚本行为，线上部分见实施证据表第三列 |
| Coherence | 实现与 design D1–D19 一致；手册的上线顺序与登录约定 §13 不一致（C1）；design 有一处与事实不符（W5） |

### CRITICAL（处理：均未修，本会话只验不改）

**C1 手册让 owner 在切换窗口的前置步骤之前发布秘书** — `infra/README.md:331-340`
- 触发：第二次授权验收通过后，照「验收通过后：发布秘书」当天让管理员跑秘书的 `deploy/release.sh`。
- 事实：秘书 PR 122（草稿，「暂勿合并」）要求合并和发布前依次完成：博客切换已上线、`db-split.sh step2`（不做则新任务连不上数据库）、`db-split.sh move-users`。`docs/contracts/login.md` §13 同样是「先确认前两步都已上线，再搬账号、合并秘书的 PR、装新 App」。手册这一节一项都没提；第 133 行只说 `step2`、`move-users` 属于切换窗口，全手册没有这个窗口的步骤。`release.sh` 发布的是秘书目录里当前检出的代码。
- 后果：在秘书 `main` 上跑，等于没做任何事（owner 以为切换做完了）；在 PR 分支或合并后跑而没做 `step2`/`move-users`，秘书登录中断、老用户账号不在登录服务里。PR 122 标明这是单向门。
- 建议：删掉这一节，改成一句「到此本站上线结束；秘书切换另按约定 §13 第 3 步做，前提是博客已切换」，或把完整顺序和每步的成功判据、失败处理写全。

**C2 全量检查没有通过** — `.gitleaks.toml:71`（已知项）
- 事实：`b5e78bb` 的 GitHub `check` 失败于 `apps/api/tests/unit/test_gitleaks_config.py`（放行字面量上方缺说明注释），本机复现 1 failed。`make test` 停在这里，`infra-check` 这次没在 GitHub 上跑。
- 后果：不能合并；发布工作流先跑 `make check`，首次发布也会停在这里。
- 建议：在该字面量正上方补注释，等 GitHub 全绿（含 `infra-check`）。

### WARNING（处理：均未修）

**W1 本分支不含第二步登录功能** — 分支整体
- 事实：`HEAD` 落后 `origin/main`（`2be1b7b`，PR #15 `add-login-consent-and-deletion`）33 个提交。委托说明写的「已合进本分支」与事实不符。`git merge-tree` 无冲突；合并后的临时树上 `infra/tests` 91 个断言通过（跳过 1），脚本测试与 `make check` 没在合并树上跑过。
- 后果：实际发布的是 `main` 合并后的代码（多一个 `account-events` 迁移、注销账号、向秘书发通知），这个组合还没有任何全量检查结果。
- 建议：先合入 `origin/main`，再以 GitHub 全量结果为准。

**W2 `base.sh` 依赖 owner 本机能访问秘书和博客** — `infra/base.sh:107-121,176,248`
- 触发：owner 机器或公司网络访问不了域名（design Risks 和 `infra/README.md` 踩坑表都写明会发生）。
- 后果：`check_health 1` 直接停，`base` 部署不了；如果只在部署后断网，脚本报失败。与 design Goals「上线不靠 owner 本机访问站点」不符。
- 建议：手册在第 3 步前写明「必须在能访问两个健康地址的网络上跑」，或提供经 Actions 检查的替代做法。

**W3 临时导入试验没有可执行的步骤** — `infra/README.md:438`
- 事实：要求建「一条临时记录和一个临时栈」，没给临时模板、记录建法、`--resources-to-import` 内容和清理命令；`dns-import.json` 写死根域名，`edge.sh`/`dns.sh` 都用不上。
- 后果：owner 走到这里只能跳过，或手改出一个对根域名生效的命令。
- 建议：给出完整的临时模板和命令，或明确写「这一步暂不做」。记录留在栈外不影响站点。

**W4 合并前提与证据文档过时** — `infra/README.md:122`、本文件「只能上线后确认」末条（已知项）
- 事实：建库第一步已于 2026-12-25 22:48 完成，手册仍写「还没跑」并让管理员再做 `step1`；上线前联调已做完而文档没更新。
- 后果：owner 重复做建库步骤，或误判前提未满足。
- 建议：更新两处。

**W5 design 声称数据库告警归秘书，秘书没有这类告警** — `design.md:414`（Baseline Compliance，arch §8 偏离理由）
- 事实：`git grep` 秘书 `origin/main` 的 `deploy/`，没有 `AWS/RDS`、`FreeStorageSpace`、`DatabaseConnections`；只有支付和排障告警。
- 后果：owner 批准这条偏离时依据的前提可能不成立，共用数据库写满或连接耗尽没有任何告警。线上是否有手工建的告警需确认（Q3）。
- 建议：线上没有就改掉理由让 owner 重新确认，或另开 change 补告警。

**W6 「事件发给 owner」的链路完全依赖别人的告警主题，离线无证明** — `infra/cfn/base.yaml:243-333`、`infra/README.md` 第三次授权
- 事实：五个告警都指向秘书的主题；手册只手动触发 `curryxu-com-auth-5xx` 一次，这能证明主题订阅和投递，不能证明指标过滤器匹配 `account_event_stuck`、`HealthyHostCount` 维度取到值。
- 后果：后两类告警配错时一直显示 OK（`notBreaching`）或误报，出事才发现。
- 建议：上线后在控制台确认 `unhealthy` 告警从 ALARM 回到 OK 且有数据点；用注销测试账号那次通知重试确认 `account-event-stuck` 实际报警（手册已预期会报，加一句「没收到邮件就查过滤器」）。

### SUGGESTION（处理：记录，未修）

- S1 `infra/iam/curryxu-com-deploy.json:11`：`ModifyRule`、`DeleteRule`、`*Tags` 覆盖整个 `mysecretary-alb` 的全部监听器规则（含博客），本机身份能改或删别站规则；请 owner 知情，之后可试用 `elasticloadbalancing:RulePriority` 类条件收窄。同文件 `route53:ChangeResourceRecordSets` 覆盖整个托管区（含 `mysecretary`、`blog` 记录），可用 `route53:ChangeResourceRecordSetsNormalizedRecordNames` 收窄。
- S2 `infra/cutover.sh:155`：别名在新分发且栈一致时直接返回，不看别名是否已部署生效；回显可加上分发状态。
- S3 `.github/workflows/curryxu-com-release.yml:27`：`url` 默认 `https://curryxu.com`，首发忘填时发布已完成才在检查处失败；切换前可让输入必填。
- S4 `infra/README.md:440` 起与 `infra/dns.sh`：导入未验证，保持记录在栈外是更稳的默认。
- S5 `infra/README.md:328`：误用秘书邮箱时只说「再跑一次搬账号脚本」，没给命令和身份。
- S6 `infra/README.md` 拆除顺序：删 `base` 会连 ECR 镜像一起删（`base.yaml` 的 `EmptyOnDelete: true`），已写明；首次部署失败的回退提示同样会删镜像，可在 `base.sh` 的提示里带一句。
- S7 `infra/README.md:104-112`：「不带边界建角色应被拒绝」放在「权限」节、要求早于 `base.sh`，但「上线」清单里没有单列这一步，容易漏；漏了之后只能得到 `EntityAlreadyExists`。
- S8 `design.md:334-335`：D19 的「偏离 D3」「放宽 D3 的备用条件」没有批准人和日期（Agent 自定）；请 owner 或协调者在 G2 确认并写上日期。

### 改坏试验

在临时目录副本里改，工作树未动；副本目录 `curryxu-mut-{tgy6lcxr,v7lp6ija,lnwfg05a,s6dqf7g0,2jvwq5zo}`（系统临时目录），未删除。

| # | 改坏 | 结果 |
|---|---|---|
| 1 | 110 规则去掉 `X-Origin-Verify` 条件 | 红：`test_bypass_cdn_110_requires_host_and_origin_secret` 等 2 个 |
| 2 | `base.sh` 跳过优先级检查 | 红：「优先级已被占用」110、111 |
| 3 | 迁移失败后继续发布 | 红：「迁移失败」两个退出码 |
| 4 | 删除前不管 DNS 是否在新分发 | 红：「DNS 还指向旧分发」A、AAAA |
| 5 | CI 信任策略放开到所有分支 | 红：`test_only_main_branch_of_this_repository` |

另探了一次：`cleanup-old.sh` 在分发、OAC、桶都已删掉后重跑，退出 0，不会误删。

### 本会话自己跑过的

- `infra/tests` Python 断言：91 个，跳过 1，通过。假命令脚本测试（`/bin/bash` 3.2）：254 通过、0 失败、1544 条断言。
- `infra/iam/` 两个文件与 design 的两段 JSON 解析后一致，非空白字符 3440、6062（上限 6144）。
- 按本委托要求，没跑 `make check`、`make e2e`。
- 没核实：两份策略与 CI 角色的权限是否够用只对照了服务授权清单和处理器 schema，没试部署。部署策略没有 `logs:DescribeIndexPolicies`、`logs:DescribeResourcePolicies`（日志组处理器 schema 列出，且无资源级授权），首建 `base` 时留意这两个动作名。

### 待线上确认

- Q1 秘书 `mysecretary-alb` 443 监听器现有规则的优先级与条件：有没有占 110、111，有没有优先级小于 110 且会匹配 `curryxu.com` 或 `/*` 的规则；证书数是否接近上限。
- Q2 用户 `curryxu` 挂着的全部策略里有没有别的 `iam:*` 写权限；`mysecretary-4-iam-roles-OPTIONAL` 是否已摘。
- Q3 CloudWatch 里有没有数据库存储、连接数告警；告警主题的邮件订阅是否仍是已确认。
- Q4 `curryxu.com` 区里 A、AAAA 是否都是指向 `d1swogufpdr3am.cloudfront.net` 的别名记录（脚本要求两条都在）。
- Q5 旧分发 `EDBL6ZL4AAU2D` 是否启用、别名只有 `curryxu.com`、旧桶是否开过版本控制。
- Q6 账号里 `token.actions.githubusercontent.com` OIDC 提供商是否存在、audience 含 `sts.amazonaws.com`。
- Q7 成本分配标签 `Project` 是否已激活（预算按它统计）。

### 复查（修复后）

- 时间：2026-12-26 01:48（+0800）
- 范围：`git diff eb2df31 8a864ec`（`eb2df31` 是合入 `origin/main` 的合并提交）。只复查这次改动，沿用上一轮 verify 的会话，不是新上下文。
- 没有运行任何 AWS 命令。
- 全量检查：`8a864ec` 在 GitHub 上 `check`、`e2e`、`security` 全部通过，含 `infra-check`：<https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51823012551>。本会话用 `gh` 只读核对过；`git fetch` 后本分支不落后 `origin/main`。

**结论：CRITICAL 0，WARNING 0，SUGGESTION 3。可以归档、合并；可以按手册上线。** 本节之后的提交只改本文件。上线前仍要先做手册里的前置项（贴两份策略、摘掉 `mysecretary-4-iam-roles-OPTIONAL`、升级 AWS CLI）；权限是否够用、移域名、告警是否会响，只能在线上确认。

| 原编号 | 复查结果 |
|---|---|
| C1 | 已解决。发布秘书一节已删；剩下的一句所列顺序与秘书 PR 122、约定 §13 一致 |
| C2 | 已解决。见上面的 GitHub 结果 |
| W1 | 已解决。已合入 `origin/main`，合并后的组合通过了全量检查 |
| W2 | 已解决。脚本和手册命令里没有再从本机访问 `*.curryxu.com` 的地方 |
| W3、S4 | 已解决。记录导入整个删除，`dns.sh` 只剩 `point-new` |
| W4 | 已解决。联调记录核对过：归档的 `add-login-consent-and-deletion/verification.md`，提交 `2b473f7` |
| W5 | 已解决。加了两项数据库告警，实例标识取 `DbHost` 第一段；design 的偏离说明已改 |
| W6 | 已解决（手册步骤）。实际会不会响要上线后按第三次授权确认。等待时间与 `retry-delay.ts` 对得上：首条日志约在注销后 64 分钟 |
| S2、S3、S5、S6、S7 | 已解决 |

剩下的 SUGGESTION（不阻塞）：

- S1（已接受）：部署策略能改共用负载均衡上别站的规则和整个托管区的记录，本次不收窄；已批准（owner 2026-12-26）。
- S8（已解决）：D19 两处偏离 D3 与 `logs:Describe*` 的放宽已批准（owner 2026-12-26）。
- N1（保留，以后再改）`infra/base.sh:117-141,219-221`：部署前基线取「当时的健康实例数」。秘书或博客正在滚动发布时基线可能是 2，之后回到 1，会误报「健康实例不够」。重跑安全（栈已建好，空变更集，重新取基线），手册也写了重跑。可把要求改为不超过服务的期望任务数。反过来，部署后第一次读到达标就通过，稍后才变坏的看不到，靠手机打开两个健康地址补上。

**其他复查点**

- 目标组识别：取默认动作与 110、111 以外规则的全部 `targetgroup` ARN，含按权重转发；一个都认不出、或任一查询失败，在任何写操作之前停下。删除首次创建失败的栈已挪到这些检查之后。
- 删掉记录导入后：`edge.sh`、`dns.sh`、`cutover.sh`、拆除顺序和手册里没有指向已删功能的步骤；根域名记录从不在栈里，删 `edge` 栈后要人工处理，手册已写。
- 四次授权按「只有这台电脑和一部手机」走读：脚本与手册命令只用 AWS 接口、`*.cloudfront.net`、S3 和 GitHub；看页面、收邮件用手机流量。部署策略覆盖手册新增的 `filter-log-events`、`describe-metric-filters`、`describe-alarms`。没有找到做不到的步骤（走读，未实跑；前提是这台电脑能打开 AWS 控制台和 GitHub）。
- 合入登录第二步：没有新环境变量，新迁移由同一个迁移任务执行，页面路由没有变化，注销通知从任务公网出站。没有发现部署侧遗漏。

**改坏试验**（临时目录副本，工作树未动，未删除：`curryxu-mut2-*`；对照组原样通过：断言 102 个跳过 1，`base` 脚本测试 43 个通过）

| # | 改坏 | 结果 |
|---|---|---|
| n1 | 健康检查漏掉默认动作的目标组 | 红，3 个用例 |
| n2 | 部署后只要求 1 个健康实例 | 红 |
| n3 | 部署后不查健康 | 红，5 个用例 |
| n4 | 数据库实例标识传成整个端点 | 红 |
| n5 | 存储告警不发通知 | 红 |
| n6 | 工作流 `url` 又给默认值 | 红 |

**Baseline Compliance 更新**：arch §2 绿灯现在符合（上面的 GitHub 结果）；arch §8 数据库告警不再偏离，仍偏离的是静态页 5xx 告警（design 已写明）。其余同下表。

## Baseline Compliance

对照 `docs/baseline/arch.md`；本 change 不改界面，`docs/baseline/design.md` 不适用。

| 条款 | 结果 |
|---|---|
| §1 CloudFormation + bash，Region | 符合；目录 `infra/` 是 design D1 偏离，owner 2026-12-25 批准 |
| §1 CI/CD、§8 发布（`production` 手动批准） | 偏离，D10，arch §8 已登记批准 owner 2026-12-25 |
| §2 绿灯 = `make check` | 符合（复查时更新：`8a864ec` 的 GitHub 检查通过；首次 verify 时不符合，C2） |
| §4 外部调用设超时 | 基本符合：AWS 经 `aws_cli` 设连接与读超时，`curl` 有 `--max-time`，docker、pnpm、git 经 `with_timeout`（macOS 无 `timeout` 时不生效，只影响本机） |
| §4 密钥不进代码与镜像、不打日志 | 符合 |
| §4 依赖与镜像锁版本 | 符合；工作流 action 固定到提交号 |
| §5 每个 Scenario 有按名对应的测试 | 符合 |
| §7 最小权限、OIDC、S3 私有 | 基本符合，见 S1；D16 中 CI 角色与边界的补充已批准（owner 2026-12-26） |
| §8 告警（数据库存储与连接数） | 符合（复查时更新：本站已加两项告警，已批准（owner 2026-12-26）） |
| §8 回滚、日志保留 | 符合 |
| §9 排除目录 | 符合 |

没有未批准的偏离：D19 两处偏离 D3（S8，是偏离本 change 的设计而非基线）与 D16 的权限补充均已批准（owner 2026-12-26）。

## Verify 处理记录

2026-12-26，由实施方在 `eb2df31`（已合入 `origin/main`，含 `add-login-consent-and-deletion`）之上修复，一个提交。上面 checker 的结论与「均未修」的标注保持原样，处理结果以本节为准。没有运行过任何改 AWS 或 GitHub 的命令，没有推送。

### 逐条处理

| 编号 | 处理 |
|---|---|
| C1 | 已修。手册删掉「验收通过后：发布秘书」，改为一句：本站上线到此结束，之后的切换按约定 §13、由协调者安排 |
| C2 | 本机已修：说明注释移到该字面量正上方，`test_gitleaks_config.py` 通过。**GitHub 还没跑**，所以「`make check` 通过」仍未达成 |
| W1 | 已合入 `origin/main`（`eb2df31`），并核对合并后的组合：见下 |
| W2 | 已修。`base.sh` 不再访问秘书和博客的网址，改查它们目标组的健康实例；`cutover.sh` 的提示和手册改为用手机流量或 Actions |
| W3、S4 | 已修（改为不做）。根域名 A、AAAA 永远留在栈外；删掉 `dns.sh import`、`dns-import.json`、`ManageDnsRecords` 与 `HostedZoneId` 参数、两条记录资源和对应测试；理由在 design D12 |
| W4 | 已修。手册、design 和本文件「Implementation Evidence」改为已完成 |
| W5 | 已修。`base` 栈加 `curryxu-com-db-free-storage`、`curryxu-com-db-connections` 两个告警；design 的偏离说明改掉；费用表加约 0.2 美元/月 |
| W6 | 已修（手册）。「第三次授权」加两步：确认 `unhealthy` 有数据点且从 ALARM 回到 OK；用测试账号的注销通知确认 `account-event-stuck` 真的发邮件。实际结果要上线后才有 |
| S1 | 没改策略。design D16 写明这台电脑的身份能改共用负载均衡上别站的规则和整个域名的 DNS 记录，owner 粘贴策略前会被告知 |
| S2 | 已修。`cutover.sh new` 没有要做的时，打印分发状态；不是 `Deployed` 时说明还没全部生效 |
| S3 | 已修。工作流 `url` 去掉默认值、改为必填；手册的发布、回滚、检查命令都带上 `url` |
| S5 | 已修。写明身份与命令（`deploy/db-split.sh move-users`），并说明验收时账号还没搬、通常不用重跑 |
| S6 | 已修。`base.sh` 的删栈提示写明 ECR 镜像会一起删掉 |
| S7 | 已修。「不带边界建角色应被拒绝」列为第一次授权的第 3 步 |
| S8 | D19 两处偏离 D3 记为「协调者 2026-12-26 同意，会列给 owner」，**不是 owner 批准** |
| 协调者 9 | `AUTH_EXTRA_PUBLIC_KEYS` 平时存一个空格；`secrets.sh` 判断有没有值前先去空白；手册删掉空值没实测的一段 |
| 协调者 10 | 部署策略 `logs:DescribeLogGroups` 改为 `logs:Describe*`；另把只为记录导入放宽的 `route53:ListHostedZones*` 改回 `route53:ListHostedZonesByName`（实施方自定）。三处 JSON 解析后一致，6059 个非空白字符 |

「待线上确认」Q1–Q7 由协调者侧另行只读查询，不在本节。

### 合并后的核对（W1）

- 环境变量：登录服务读的变量只在 `config.ts` 解析；`app.yaml` 与它逐个对上（`AUTH_EMAIL_DAILY_LIMIT` 用缺省值）。注销通知用的是已有的 `AUTH_SECRETARY_ORIGIN`、`AUTH_SITE_ORIGIN` 和签名私钥，没有新变量。迁移任务带齐数据库变量。测试：test_app.py::test_every_variable_the_code_reads_is_set、test_every_database_variable_the_code_reads_is_set。
- 第二个迁移（`account-events`）登记在 `database.ts` 里，由同一个迁移任务执行。测试：test_app.py::test_one_task_runs_every_migration。
- `account_event_stuck`：测试直接运行 `apps/auth/src/account-events/stuck-log.ts`，用它打印出的行核对过滤器字段。另用 AWS 的只读接口 `logs:TestMetricFilter` 试过同格式的一行：匹配；`event` 嵌在 `message` 里的一行：不匹配（代码不这样写）。

### 本机检查（修复后，2026-12-26）

| 命令 | 结果 |
|---|---|
| `make infra-check` | 退出 0。模板与工作流断言 102 个（跳过 1）；脚本测试 250 通过、0 失败、1527 条断言；cfn-lint、`bash -n`、shellcheck、actionlint、镜像主机名检查（带一个空格的 `AUTH_EXTRA_PUBLIC_KEYS`）通过 |
| `cd apps/api && uv run pytest tests/unit/test_gitleaks_config.py` | 2 passed |
| `openspec validate add-curryxu-com-deployment --strict` | 通过 |
| gitleaks v8.30.1 历史扫描（容器 `--network none`，临时克隆加上本次改动，命令同 `ci.yml`） | 492 个提交，无命中；对照：往同一测试文件放一个临时生成的私钥，报出 1 条。克隆与密钥已删 |
| IAM Access Analyzer `ValidatePolicy`（只读），部署策略里改过的那一条语句 | 无发现 |

- 脚本测试比修复前少，是因为记录导入的用例随功能删除。
- 改坏试验（临时副本，已删除）：把日志的 `event` 改名、去掉第二个迁移的登记、让 `config.ts` 多读一个变量，对应的三个测试分别变红。`AUTH_EXTRA_PUBLIC_KEYS` 给一个非空白的无效值时，镜像拒绝启动。
- 镜像检查用的是本机已有的 `curryxu-auth:local`，构建于合并 `add-login-consent-and-deletion` 之前；合并后的镜像由 GitHub 上的 `make check` 重新构建检查，还没有结果。

### Q1–Q7 线上现状（实施会话，2026-12-26，只读命令；身份 `user/curryxu`，账号号码打码）

| 项 | 查到的 | 与脚本假设 |
|---|---|---|
| Q1 共用监听器 | 443：优先级 100（`host-header` = `blog.curryxu.com` → `curryxu-blog-web-tg`）和默认规则（→ `mysecretary-tg`），110、111 空着，挂 2 张证书；80：只有跳转。两个目标组各 1 个 `healthy` 目标 | 一致 |
| Q2 用户 `curryxu` 的策略 | 托管策略 8 个：`IAMUserChangePassword`、`ListCurryPersonalBucket`、`curryxu-blog-deploy`、`mysecretary-1-release`、`mysecretary-2-ops-debug`、`mysecretary-3a-base-stack`、`mysecretary-3b-app-ops-stacks`、`mysecretary-4-iam-roles-OPTIONAL`；内联 1 个 `deny-bedrock`（只有拒绝）。`mysecretary-4-iam-roles-OPTIONAL` **尚未摘** | 托管策略正文本身份读不到（无 `iam:GetPolicy`），**其余策略里有没有别的 `iam:*` 写权限查不到** |
| Q3 告警 | 共 8 个（博客 4、秘书 4），**没有数据库存储、连接数告警**；主题 `mysecretary-alerts` 的邮件订阅已确认 | 按清单在本站加两个告警 |
| Q4 根域名记录 | `curryxu.com` 的 A、AAAA 都是指向 `d1swogufpdr3am.cloudfront.net` 的别名记录 | 一致 |
| Q5 旧分发与旧桶 | 本身份没有 `cloudfront:GetDistribution`、`ListDistributions`、`s3:GetBucketVersioning`，**分发是否启用、别名、旧桶是否开过版本控制都查不到**。账号里有 `curryxu-com-site-*` 桶；分发默认域名直接访问返回 200 | 贴上部署策略后按手册再查；`cleanup-old.sh` 对版本控制和别名都先查后删 |
| Q6 OIDC 提供商 | `token.actions.githubusercontent.com` 存在，audience 含 `sts.amazonaws.com` | 一致 |
| Q7 成本分配标签 | `Project` 为 `Active` | 一致 |

另查到：共用库 `mysecretary-db`，`db.t4g.micro`，20 GB，未开存储自动扩容，PostgreSQL 16.16。账号里还没有任何 `curryxu-com-*` 栈。

修复提交 `cf7dcc2` 的复审（实施会话派出的独立评审，2026-12-26）：Critical 0、Important 0、Minor 3，未再改代码。

- `base.sh` 部署后要求健康目标数不少于部署前：部署前后别站正在滚动更新时可能误报失败（重跑即可）；部署后只看到第一次合格读数，之后才变坏的看不到。
- 旧版 `secrets.sh` 若已经建过密钥，里面的空串不会被 `init` 改成空格。本实施从未对真实账号运行过脚本，账号里也还没有 `curryxu-com-*` 栈；密钥是否存在本身份读不到。
- 手册「权限」节没有直接写 D16 里关于别站规则与域名记录的那段提醒（协调者说会在粘贴前告知 owner）。

## G2

- G2（2026-12-26）：owner 在待办里同意两件事（经协调者转达）。
  1. 归档并合并部署脚本，原话是「可以，你来合并」。
  2. 和原来批准的方案不同的几处改动，原话是「可以」。列给 owner 的是：权限多了十几项（D16 对照表里的全部，含 `logs:Describe*`）；这台电脑能改秘书和博客在负载均衡上的规则，也能改整个 curryxu.com 的 DNS；DNS 记录留在栈外；加两个数据库告警；切换失败时多了两种退回旧站的办法（D19 对 D3 的两处偏离）。
- S1 按上面第 2 项接受，S8 已解决；N1 保留，以后再改。最新一次 OpenSpec Verify（复查）CRITICAL 0、WARNING 0。

归档后检查（2026-12-26，在 `92a4a91` 上，本机）：

- `openspec validate --all --strict`：9 通过，0 失败。
- `.sdd/scripts/check.sh`：退出 0，16 通过，0 失败。
- `make infra-check`：退出 0。模板与工作流断言 102 个（跳过 1）；脚本测试 250 通过、0 失败、1527 条断言。
- 规格同步：新建 `openspec/specs/curryxu-com-deployment/spec.md`，13 个 Requirement、29 个 Scenario，与 delta 逐字一致。
- 没有跑 `make check`、`make e2e`；全量结果以推送后的 GitHub 检查为准。
