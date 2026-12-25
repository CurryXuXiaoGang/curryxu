# Verification: add-login-service

## Implementation Evidence

记录时间：2026-12-25 21:14（本机时间）｜代码提交：`88909b9`

### 全量检查（`make check`，在 GitHub 上跑，草稿 PR #13）

协调者 2026-12-25 起全量检查以 GitHub 结果为准，推送与查看结果由协调者做；下表的结果来自协调者的通知。

| 提交 | 覆盖 | 结果 | 运行 |
|---|---|---|---|
| 960a9f1 | Task 1、2 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51773020908 |
| b62e475 | Task 3、4 | 通过（`check` 首次因 ECR Public 下载限额失败，重跑通过） | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51775499207 |
| e009099 | Task 5 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51776943635 |
| 7734fa0 | Task 6 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51777902164 |
| f47d020 | Task 7 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51779060017 |
| b28464d | Task 8 | **失败**：329 个测试中 1 个失败（见下） | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51779948329 |
| 98a7d57 | Task 8、9、测试修复 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51784938825 |
| 6b547b8 | Task 10 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51786519545 |
| 88909b9 | 回源密钥长度与终审修补 | **还没有结果**（提交时尚未推送） | — |

b28464d 的失败：`reset-password.test.ts`「重置后旧会话失效：与旧密码登录并发」，`expected 0 to be greater than 0`。原因：错开时间只推迟登录、从不推迟重置，GitHub 机器上登录每次都输，没有测到并发；本机原测试 40 轮只赢 1 次，加 30ms 可复现。修法：两种先后次序由测试用锁和拦截点固定（`apps/auth/test/integration/gate.ts`），其他靠时间的并发用例一起改，只改测试（6b679ca、98a7d57），改过的文件本机连跑 20 遍全过。

本机早先几次 `make check`（Task 1、2）因高负载在未改动的 `apps/web` 测试上超时，重跑通过。

### 本机检查（提交 `88909b9`，负载约 100）

| 命令 | 退出码 | 摘要 |
|---|---|---|
| `pnpm --dir apps/auth test` | 0 | 24 个文件、413 个测试通过 |
| `pnpm --dir apps/auth lint` | 0 | ESLint、Prettier 通过 |
| `pnpm --dir apps/auth typecheck` | 0 | `tsc --noEmit` 通过 |
| `pnpm --dir apps/auth build` | 0 | 通过 |
| `openspec validate add-login-service --strict` | 0 | valid |
| `.sdd/scripts/check.sh` | 0 | 全部通过 |

`make e2e` 本机未跑（本 change 无界面）；GitHub 的 e2e 作业随上表各次通过的运行一起通过。Task 10 另跑过 `make auth-dev`（端口 5433，独立 compose 项目名）：`/readyz` 200，`/api/legal/version` 两个版本均为 `2026-12-23`，之后已清理。

### 基线自检

| 项 | 方法 | 结果 |
|---|---|---|
| 不改 `apps/web`、`apps/api`、`deploy/`、`deploy.yml` | `git diff --name-only e1d5c38 HEAD -- …` | 无输出 |
| `strict` 下不用 `any` | grep `apps/auth/src` 的 TypeScript | 无（仅协议 HTML 里的英文单词） |
| `synchronize` 恒为 false | grep | 仅 `database.ts` 的 `synchronize: false` |
| 手写 SQL 只在 `*.repository.ts` 与迁移 | grep SELECT/INSERT/UPDATE/DELETE | 无其他位置 |
| 不用 `trust proxy` | grep | 无 |
| 业务时间取自 `Clock` | grep `new Date()` | 仅 `clock.ts` |
| 基础镜像不用 `latest` | Dockerfile | `node:26-bookworm-slim` |
| 仓库不含私钥 | `git grep 'PRIVATE KEY' -- apps/auth` | 无 PEM |
| 其余条款 | 见 design.md 的 Baseline Compliance | 留给 verify 阶段逐条核对 |

### 评审

10 个 Task 各经一次独立评审；终审（整个分支）结论为「修后可合并」，重要问题 1 个（keep-alive 短于 ALB 空闲超时）已在 `88909b9` 修复并经复审。终审提出、没有改的一条：生产环境缺 `DB_*` 时服务仍能启动（D21），由 owner 决定。

### Scenario → 测试覆盖

按场景名在测试里匹配（77 个场景全部匹配到）。

| Requirement | Scenario | 测试文件（`apps/auth/test/`） |
|---|---|---|
| 发送邮箱验证码 | 注册验证码发到规范化后的邮箱 | integration/send-code.test.ts |
| 发送邮箱验证码 | 已注册邮箱申请注册验证码 | integration/send-code.test.ts |
| 发送邮箱验证码 | 重置用途不泄露邮箱是否注册 | integration/send-code.test.ts |
| 验证码的有效期与发送次数限制 | 60 秒内重复发送 | integration/send-code.test.ts |
| 验证码的有效期与发送次数限制 | 一小时内第 6 次 | integration/send-code.test.ts |
| 验证码的有效期与发送次数限制 | 过期与次数用尽 | integration/register.test.ts |
| 邮件发送失败可立即重试 | 失败后立即重试成功 | integration/send-code.test.ts |
| 邮件发送失败可立即重试 | 旧验证码仍可用 | integration/register.test.ts、integration/send-code.test.ts |
| 全站发信总量上限 | 超出上限 | integration/send-code.test.ts |
| 全站发信总量上限 | 已注册与未注册邮箱结果相同 | integration/send-code.test.ts |
| 全站发信总量上限 | 重启后不清零 | integration/send-code.test.ts |
| 全站发信总量上限 | 上限可配置且随时间恢复 | integration/send-code.test.ts |
| 邮箱验证码注册 | App 注册成功 | integration/register.test.ts |
| 邮箱验证码注册 | 网页注册成功 | integration/register.test.ts |
| 邮箱验证码注册 | 同一验证码并发提交 | integration/register.test.ts |
| 注册输入校验 | 密码过短不消耗验证码 | integration/register.test.ts |
| 注册输入校验 | 协议版本缺失或过期 | integration/register.test.ts |
| 邮箱密码登录 | 网页登录成功 | integration/login.test.ts |
| 邮箱密码登录 | 网页登录需重新同意协议 | integration/login.test.ts |
| 邮箱密码登录 | App 登录不受协议版本影响 | integration/login.test.ts |
| 邮箱密码登录 | 失败时不区分原因 | integration/login.test.ts |
| 连续输错密码后锁定 | 第 5 次后锁定 | integration/login.test.ts |
| 连续输错密码后锁定 | 4 次不锁，锁定期满可再登录 | integration/login.test.ts |
| 用验证码重置密码 | 重置后旧会话失效 | integration/register.test.ts、integration/reset-password.test.ts |
| 用验证码重置密码 | 用途不符或账号不存在 | integration/reset-password.test.ts |
| 两种客户端的令牌传递 | App 请求忽略 Cookie | integration/register.test.ts、integration/session.test.ts |
| 两种客户端的令牌传递 | 网页请求忽略请求体里的令牌 | integration/session.test.ts |
| 网页会话 Cookie 的属性 | 线上配置下登录 | integration/login.test.ts、integration/register.test.ts、unit/cookies.test.ts |
| 网页会话 Cookie 的属性 | 本机配置下登录 | integration/login.test.ts、integration/register.test.ts、unit/cookies.test.ts |
| 网页会话 Cookie 的属性 | 续期只重发访问令牌 | integration/session.test.ts |
| 网页会话 Cookie 的属性 | 会话失效时清除 | integration/session.test.ts、unit/cookies.test.ts |
| 访问令牌的格式 | 用公钥可校验 | integration/login.test.ts、unit/keys.test.ts |
| 访问令牌的格式 | 没有昵称的账号 | integration/login.test.ts、unit/keys.test.ts |
| 公开签名公钥 | 换密钥期间同时提供 | integration/jwks.test.ts |
| 公开签名公钥 | 不泄露私钥 | integration/jwks.test.ts |
| 启动时校验密钥与配置 | 缺私钥拒绝启动 | unit/config.test.ts |
| 启动时校验密钥与配置 | 线上地址或 Cookie 域不对 | unit/config.test.ts |
| 启动时校验密钥与配置 | 回源密钥过短 | unit/config.test.ts |
| 启动时校验密钥与配置 | 本地环境自动生成临时密钥 | integration/jwks.test.ts、unit/config.test.ts、unit/keys.test.ts |
| 会话续期 | 并发续期都成功 | integration/session.test.ts |
| 会话续期 | 续期延长有效期 | integration/session.test.ts |
| 会话续期 | 失效的会话 | integration/session.test.ts |
| 会话续期 | 网页未同意新版协议 | integration/session.test.ts |
| 退出登录 | 退出后不能续期 | integration/session.test.ts |
| 退出登录 | 无效令牌退出 | integration/session.test.ts |
| 查询当前会话状态 | 已登录与需要同意协议 | integration/session.test.ts |
| 查询当前会话状态 | 未登录或会话失效 | integration/session.test.ts |
| 查询当前会话状态 | 查询不续命 | integration/session.test.ts |
| 网页写请求的来源校验 | 子站可续期但不能登录 | integration/origin.test.ts、unit/origin.test.ts |
| 网页写请求的来源校验 | 缺失或名单外的来源 | integration/origin.test.ts |
| 网页写请求的来源校验 | 名单随配置变化 | integration/origin.test.ts、unit/origin.test.ts |
| 网页写请求的来源校验 | App 不带 Origin | integration/origin.test.ts |
| 跨域访问只开放给续期与退出 | 秘书站的预检 | integration/origin.test.ts |
| 跨域访问只开放给续期与退出 | 其他接口与名单外来源 | integration/origin.test.ts |
| 按访客地址限流 | 四个接口共用额度 | integration/throttle.test.ts |
| 按访客地址限流 | 续期不受限，跨站请求不耗额度 | integration/throttle.test.ts |
| 按 CloudFront 记录的地址识别访客 | 不同访客分别计数 | integration/throttle.test.ts、unit/client-ip.test.ts |
| 按 CloudFront 记录的地址识别访客 | 在前面追加伪造地址无效 | integration/throttle.test.ts、unit/client-ip.test.ts |
| 拒绝绕过 CloudFront 的请求 | 直连被拒绝 | integration/origin.test.ts、unit/origin.test.ts |
| 拒绝绕过 CloudFront 的请求 | 健康检查与换密钥 | integration/origin.test.ts、unit/origin.test.ts |
| 错误格式与语言 | 英文提示 | integration/errors.test.ts、integration/login.test.ts |
| 错误格式与语言 | 无法解析的请求与内部错误 | integration/errors.test.ts、integration/login.test.ts |
| 响应不缓存 | 成功响应 | integration/login.test.ts |
| 响应不缓存 | 错误响应与协议接口 | integration/errors.test.ts、integration/login.test.ts |
| 日志不含敏感信息 | 发信失败 | integration/send-code.test.ts、unit/logging.test.ts |
| 日志不含敏感信息 | 内部错误 | integration/errors.test.ts、integration/login.test.ts |
| 健康检查 | 正常 | integration/health.test.ts |
| 健康检查 | 数据库不可达 | integration/health.test.ts |
| 账号表接收迁入的账号 | 迁入账号直接登录 | integration/login.test.ts |
| 账号表接收迁入的账号 | 迁移后新账号编号与重复执行 | integration/migration.test.ts、integration/register.test.ts |
| 过期数据每天清理 | 清理过期的三种数据 | integration/session.test.ts |
| 过期数据每天清理 | 保留未过期的数据 | integration/session.test.ts |
| 获取协议全文 | 默认返回中文用户协议 | integration/legal.test.ts |
| 获取协议全文 | 英文请求返回英文隐私政策 | integration/legal.test.ts |
| 获取协议全文 | 不支持的语言回退中文 | integration/legal.test.ts |
| 查询协议当前版本 | 返回当前版本号 | integration/legal.test.ts |
| 查询协议当前版本 | 版本号与语言无关且与全文一致 | integration/legal.test.ts |

## OpenSpec Verify

## Baseline Compliance

## Human Acceptance
