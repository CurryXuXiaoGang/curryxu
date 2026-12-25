# Verification

## Implementation Evidence

### 全量检查（GitHub Actions，草稿 PR #14）

| commit | 运行 | 结果 |
|---|---|---|
| 2bccb8e（Task 1–3） | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51773020964 | `check`、`e2e`、`security` 均 success（`gh run view` 读取） |
| 7321e95（到 Task 4） | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51776010371 | success |
| 4e428dd（到 Task 5，含 ci.yml 预下载步骤） | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51776943370 | success |
| a296600（到 Task 6） | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51778547959 | success |
| c803ca2（到 Task 7） | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51779725121 | success |
| 298e8db（到 Task 8） | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51783100901 | success |
| 01c5177（到 Task 9） | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51785621611 | success |
| 7fc8877（到 Task 10） | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51786646628 | success |

- `check` 第一次失败是拉取 Node 基础镜像遇到下载限额（协调者告知，重跑由协调者发起），重跑后通过。
- 本机此前在 9fbbaf2 上的 `make check` 未通过：`apps/web` 中 3 个用例超时（718 通过，机器负载 60–175），以上面的 GitHub 结果补上。
- 推送与开 PR 由协调者完成，实现会话没有向 GitHub 写入任何内容。

**最终提交还没通过全量检查**：GitHub 上最后一次运行是 7fc8877。其后的最终评审修复（7d32864、8f16914）和记录提交尚未推送，这些提交的 `make check` / `make e2e` 记为「未通过（未运行）」。

### 本机检查（只含 apps/home，代码同 8f16914；在 6b30590 上运行）

| 命令（`pnpm --dir apps/home …`） | 结果 |
|---|---|
| `exec vitest run` | 29 个文件，476 passed |
| `exec playwright test` | 73 passed |
| `exec tsc --noEmit` / `exec eslint .` / `exec prettier --check .` | 退出码均为 0 |
| `build` | 退出码 0；首屏 JS 109856 B / 上限 153600 B |
| `audit --audit-level=high` | No known vulnerabilities found |

`openspec validate add-home-site --strict`：valid。

### Baseline Compliance 自检（按 design.md 的表）

| 条款 | 检查 | 结果 |
|---|---|---|
| 不动 apps/web、apps/api、deploy/ | `git diff --stat 4ff13fe HEAD -- apps/web apps/api deploy` | 无改动 |
| apps/home 不引用 apps/web | `grep -rn 'apps/web\|\.\./web' apps/home` | 只有 `tokens.test.ts` 的逐字节比对（允许的例外） |
| arch §4 禁 any | grep | 只出现在 lint 规则自测的样例字符串里 |
| arch §4 组件里不写 fetch | grep features / components / app | 无 |
| arch §4 未净化 HTML | grep dangerouslySetInnerHTML | 只有 `LegalBody.tsx` |
| 不跳过测试、不放宽超时 | grep skip / only / setTimeout | 只有 plan 要求的超时场景 `test.setTimeout(30_000)` |
| 邮箱与密钥 | 扫描新增行里的邮箱地址 | 全部是 example.com 等示例域名；密钥扫描由 CI 的 gitleaks 覆盖（7fc8877 通过） |
| 设计基线 §2–§8 | 令牌测试、axe、320px、键盘 e2e | 随上面的 vitest 与 playwright 通过 |
| arch §6 Lighthouse | 仓库无 Lighthouse CI | 本次不度量 |
| 偏离项（Next.js、手写客户端、多语言、404/注销文案等） | design.md 表 | owner 已批准（2026-12-25），无新增偏离 |

### 需要人工确认

- 读屏播报只用 DOM 角色验证过，没有用真实读屏软件。
- 从后退缓存恢复只用派发 `pageshow` 事件测过。
- 和真实登录服务联调（发码冷却是否按用途区分、注册时的检查顺序、提示文字）。

### Scenario → 测试覆盖
Paths are under apps/home; `sign-in/` = src/features/sign-in/. Names are shortened to the part that identifies the test.

#### home-page
| Scenario | Test |
|---|---|
| 访客看到三个入口 | src/features/home/HomePage.test.tsx「三个入口」; e2e/home.spec.ts「认证服务不可用时主页照常」 (same entries, zh-CN) |
| 英文浏览器看到的主页仍是中文 | e2e/home.spec.ts「英文浏览器看到的主页仍是中文」 |
| 认证服务不可用时主页照常 | e2e/home.spec.ts「认证服务不可用时主页照常」 |
| 已登录时内容相同 | e2e/home.spec.ts「已登录时内容相同」 (placeholder cookies, not a real sign-in) |
| 直接打开和刷新登录页 | e2e/routing.spec.ts「直接打开和刷新登录页」 |
| 不存在的地址 | e2e/routing.spec.ts「不存在的地址」 |
| 两种外观的检查 | e2e/home.spec.ts「两种外观的检查（light / dark）」 |
| 小屏与键盘 | e2e/home.spec.ts「小屏与键盘」 |

#### sign-in-pages
| Scenario | Test |
|---|---|
| 英文浏览器 | e2e/sign-in.spec.ts「页面语言跟随浏览器：英文浏览器」 |
| 其他中文变体 | e2e/sign-in.spec.ts「其他中文变体」 |
| 登录成功 | e2e/sign-in.spec.ts「邮箱密码登录：登录成功」 (now also opens /account and sees the nickname) |
| 输入不合格不发请求 | sign-in/LoginPage.test.tsx「输入不合格不发请求」 |
| 小屏上密码错误 | e2e/sign-in.spec.ts「小屏上密码错误」 |
| 服务超时 | e2e/sign-in.spec.ts「服务超时」 |
| 按网络地址限流 | e2e/sign-in.spec.ts「按网络地址限流」 |
| 回到我的秘书 | e2e/sign-in.spec.ts「回到我的秘书」 |
| 不合法的 next 被忽略 | e2e/sign-in.spec.ts「不合法的 next 被忽略」 |
| 本机联调时的地址 | PARTIAL: src/lib/next-url/next-url.test.ts「本机联调时的地址」, src/lib/config/origins.test.ts「本机开发用三个 localhost 地址」 |
| 已登录时直接回到来路 | e2e/sign-in.spec.ts「已登录时不再要求输密码：直接回到来路」 |
| 状态查询失败 (/login) | e2e/sign-in.spec.ts「状态查询失败显示表单」 |
| 已登录时打开找回密码页 | e2e/reset-password.spec.ts「已登录时打开找回密码页」 |
| 对方反复跳回登录页 | e2e/sign-in.spec.ts「对方反复跳回登录页」 |
| 续期被拒绝 | e2e/sign-in.spec.ts「续期被拒绝」 |
| 同意后回到来路 | e2e/terms.spec.ts「同意后回到来路」 |
| 确认期间版本又更新 | e2e/terms.spec.ts「确认期间版本又更新」 |
| 注册成功 | e2e/register.spec.ts「注册成功」 |
| 昵称与密码都不合格 | sign-in/RegisterPage.test.tsx「昵称与密码都不合格」 |
| 协议版本已过期 | e2e/register.spec.ts「协议版本已过期」 |
| 发送成功后倒计时 | sign-in/ForgotPasswordPage.test.tsx「按钮下方提示，60 秒后重发」; e2e/reset-password.spec.ts「重置成功」 |
| 注册页邮箱已注册 | e2e/register.spec.ts「注册页邮箱已注册」 |
| 全站发信达到上限 | sign-in/RegisterPage.test.tsx「全站发信达到上限」 |
| 从邮件复制带空格 | sign-in/ForgotPasswordPage.test.tsx「从邮件复制带空格」 |
| 中间有空格 | sign-in/ForgotPasswordPage.test.tsx「中间有空格」 |
| 未勾选时获取验证码 | e2e/register.spec.ts「未勾选时获取验证码」 |
| 打开协议不丢输入 | e2e/register.spec.ts「打开协议不丢输入」 |
| 重置成功 | e2e/reset-password.spec.ts「重置成功」 |
| 验证码错误 | e2e/reset-password.spec.ts「验证码错误时提示在按钮正上方」 |
| 未登录访问账号页 | e2e/account.spec.ts「未登录访问账号页」; src/features/account/AccountPage.test.tsx (same name; content before the jump) |
| 从账号页修改密码 | e2e/account.spec.ts「从账号页修改密码」 |
| 退出登录 | e2e/account.spec.ts「退出登录后再打开账号页要登录」 |
| 状态查询失败 (/account) | e2e/account.spec.ts「账号页与退出：状态查询失败」 |
| 确认后注销 | e2e/account.spec.ts「确认后注销」 |
| 取消 | e2e/account.spec.ts「注销账号需二次确认：取消」 |
| 注销失败 | e2e/account.spec.ts「注销失败后仍为登录状态」 |
| 正文含恶意内容 | e2e/legal.spec.ts「正文含恶意内容」 |
| 加载失败后重试 | e2e/legal.spec.ts「加载失败后重试」 |
| 登录后的浏览器存储 | e2e/acceptance.spec.ts「登录后的浏览器存储」 |
| 完整流程的地址与控制台 | e2e/acceptance.spec.ts「完整流程的地址与控制台」 |
| 两种外观与小屏 | e2e/acceptance.spec.ts「两种外观与小屏」 (3 tests x light, dark) |
| 只用键盘登录和注销 | e2e/acceptance.spec.ts「只用键盘登录和注销」 |

Scenarios without any test: none.
Partly covered: 本机联调时的地址. The accept/reject decision and the localhost addresses are tested; no test signs in on a localhost build and lands on http://localhost:5173/tasks (design D15 planned it as a unit test).
