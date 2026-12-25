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

## OpenSpec Verify

- 时间：2026-12-25 21:35（+08:00）
- 检查的提交：50a799e
- 上下文：新上下文，检查者没有参与实施；先看 specs 与代码下判断，最后才核对本文件已有的证据
- 全量检查：以 GitHub 为准。50a799e 的 `check`、`e2e`、`security` 全部 success：https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51789819237 （日志：home Vitest 476 passed，home Playwright 73 passed，web Playwright 204 passed）。上文「最终提交还没通过全量检查」已过时
- 本机（只含 apps/home）：`vitest run` 476 passed；`tsc --noEmit`、`eslint .`、`prettier --check .` 通过；`build` 首屏 JS 109856 B / 153600 B；`pnpm audit` 无已知漏洞；`openspec validate --strict` valid
- 与真实登录服务对比：用 add-login-service 的 HEAD 88909b9（`git archive` 到临时目录构建；那个 worktree 当时有一处未提交改动，没有用它，也没有动它），配自起的临时 PostgreSQL，让本分支的构建产物经 HTTPS 假站点直接调它；用完已停掉进程、删除容器和临时目录

| 维度 | 结果 |
|---|---|
| Completeness | 任务 14/14；两个能力的需求都有实现 |
| Correctness | Scenario 都有测试，其中「本机联调时的地址」只部分覆盖；对真实服务有两个接口不通（C1） |
| Coherence | design.md 的决定已照做；有一处未登记的基线偏离（W1） |

### CRITICAL（1）

**C1 真实登录服务没有 `terms/agree` 和 `account/delete`**
- 位置：调用处 `apps/home/src/features/sign-in/TermsConfirm.tsx:66`、`apps/home/src/features/account/DeleteAccountPanel.tsx:72`；假服务 `apps/home/e2e/support/fake-auth/server.ts:125`、`:148` 有这两个接口，88909b9 的 `apps/auth/src/auth/auth.controller.ts` 没有。
- 触发（实测）：把库里账号的 `terms_version` 改旧后登录，点「同意并继续」：`POST /api/auth/terms/agree` 404，页面显示「请求格式不正确」；账号页点「确认注销」：`POST /api/auth/account/delete` 404，显示「注销失败，请稍后重试」，用户记录仍在。
- 后果：「重新确认新版协议」「注销账号需二次确认」两条需求在现在的服务上做不到；需要重新确认协议的人只能退出。
- 处理：本分支代码与登录接口约定一致，不需要改。两个接口在 `add-login-consent-and-deletion`（9fa86c2，规划已批准，尚无代码）。curryxu.com 上线或归档前，要在那个 change 完成后对真实服务联调这两条；若决定先归档，需协调者明确接受，并写进部署 change 的前置条件。

其余接口（send-code、register、login、password/reset、refresh、logout、session、legal 三个）实测与假服务一致：路径、请求字段、返回字段、错误格式、`Accept-Language`、两个 Cookie 的 Domain / Path / HttpOnly / Secure / SameSite / Max-Age。状态码只有 refresh 不同（真 200、假 201），客户端按任意 2xx 判断，不受影响。

### WARNING（1）

**W1 字段错误出现时读屏收不到通知**
- 位置：`apps/home/src/components/form/TextField.tsx:56`、`PasswordField.tsx`（错误 `span` 没有 live 属性）；`LoginForm.tsx:37-41`、`RegisterForm.tsx:84-85`、`ResetPasswordForm.tsx:41`（先 `focus()`，React 之后才把 `aria-describedby` 挂上）。
- 触发（实测，Chromium）：注册页用已注册邮箱点「获取验证码」，输入框获得焦点时 `aria-describedby` 为空，页面 `role=alert` 数量为 0；登录页焦点在邮箱框时按回车提交 `alice@`，没有焦点事件，也没有任何带文字的 live 区域。
- 后果：读屏用户不知道为什么没有提交，「该邮箱已注册」也听不到。违反设计基线 §7「错误出现时通知读屏」，design.md 未登记偏离。只用 DOM 与焦点事件验证，没有用真实读屏软件。
- 建议：给两个组件的错误 `span` 加 `role="alert"`（或先 `flushSync` 再移焦点，并另加常驻 live 区域覆盖焦点不动的情况），测试断言提示在 alert 里。

### SUGGESTION（5）

- S1 `apps/home/e2e/`：「本机联调时的地址」只测了 `parseNext` 与环境变量，没有在本机地址构建上登录并到达 5173；可补一个组件测试，断言最终跳转值。
- S2 `openspec/changes/archive/2026-12-25-add-home-site/design.md`「给部署 change 的约束」第 2 条：应写明运行时必须是 `cloudfront-js-2.0`（现在只写在函数注释里；函数用了 `const` 和模板字符串）。
- S3 `apps/home/src/features/sign-in/jumpGuard.ts:36`：兜底按完整地址比较，对方若在 `next` 里带每次变化的参数就拦不住；可改为按来源加路径比较（需同步改规格措辞）。
- S4 `apps/home/e2e/support/fake-auth/state.ts:23-45`：续期失效、请求错误的提示文字与真实服务不同，对齐后更能暴露问题（目前页面不显示这几条）。
- S5 真实协议正文开头有两个 `h1`，页面显示成「用户协议 / 用户协议 / 我的秘书用户协议」；正文属于登录服务，在那边处理。

### 临时改坏的 5 处（均已还原，未提交）

| 改法 | 结果 |
|---|---|
| `lib/next-url` 来源全等改成前缀匹配 | 发现：单测 2 个失败 |
| `LegalBody` 渲染未净化的 HTML | 发现：单测 4 个失败；e2e「正文含恶意内容」失败（先停在标题断言） |
| `jumpGuard` 去掉 30 秒兜底 | 发现：单测 7 个失败 |
| `entry.ts` 续期 401 也跳转 | 发现：单测 4 个失败 |
| `LoginForm` 把密码写进 sessionStorage 和控制台 | 发现：只有 e2e 2 个失败；sign-in 单测 178 个全过 |

### 安全与边缘函数

- `next`：没有找到跳到三个站之外或回到本站登录类页面的办法。
- 协议 HTML：白名单净化后才进 `dangerouslySetInnerHTML`，CSP 是第二道防线；没有找到执行脚本的办法。
- 来回跳：每次打开页面至多自动跳一次，续期失败不跳（局限见 S3）。
- 凭据：地址、页面可读存储、控制台中没有发现密码、验证码、令牌。
- `edge/viewer-request.js`：对照 AWS 文档（runtime 2.0 特性、边缘函数限制、10 KB 配额），语法、体积（约 2.4 KB）、响应结构和所用响应头都在限制内；没有在 AWS 上实跑。

### 合并判断

先修 W1 再合并。C1 不需要改本分支代码，但它是归档与上线的前置条件。另外与 `feature/add-login-service` 试合并时 `ci.yml`、`Makefile`、`docs/baseline/arch.md` 有冲突，后合并的一方解决后要重跑全量检查。

### 复查（只看 f22a50e..189d661）

- 时间：2026-12-25 22:02（+08:00）
- 复查的提交：189d661；检查者与上次是同一个会话
- 全量检查：189d661 在 GitHub 上 `check`、`e2e`、`security` 全部 success：https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51795616075 （home Vitest 485 passed，home Playwright 73 passed，web Playwright 204 passed）。上一节「本次提交尚未运行」已过时
- 本机只跑了相关文件：`vitest run src/features/sign-in src/features/legal e2e/support/fake-auth src/components` 308 passed；改坏 `PasswordField` 后 `playwright test sign-in register reset-password acceptance` 40 passed（见 W2）
- **结果：CRITICAL 1（协调者已接受）、WARNING 2、SUGGESTION 3**
- **能否归档：C1 不挡归档。建议先修 W1、W2 再归档**，两处改动都很小

#### CRITICAL（1，已接受）

- **C1** 真实登录服务仍没有 `terms/agree`、`account/delete`。协调者已接受先归档、先合并。部署 change 的现有文件里（`tasks.md` 开头、`design.md`「上线当天清单」）写的前提是 `add-login-consent-and-deletion` 已合并；**没有找到对这两个接口联调的步骤**。清单里「验收时注销测试账号」会碰到 `account/delete`，但那时域名已切换；`terms/agree` 没有任何步骤会走到。请确认联调这一条确实写进去了。

#### WARNING（2）

- **W1（原 W1 只修好一部分）同样的字段错误再次出现时读屏没有通知**
  - 已修好：错误第一次出现时有带文字的 `role="alert"`（登录、注册、找回密码三个表单实测都有）。
  - 仍不行：焦点留在出错的框里再按一次回车，页面没有任何 DOM 变化，也没有焦点事件（Chromium 实测 MutationObserver 记录为空，三个表单相同）。用按钮再次提交时，靠焦点回到输入框读出说明。
  - 原因：`TextField.tsx`、`PasswordField.tsx` 的错误节点原样保留。同一项目的 `FormAlert` 用递增的 `key` 换新节点来解决这个问题。
  - 建议：给错误节点一个按提交次数变化的 `key`；测试连续提交两次，断言第二次的 alert 是新节点。
- **W2 `PasswordField` 的 `role="alert"` 没有任何测试守着**
  - 触发：删掉 `PasswordField.tsx:50` 的 `role="alert"`，sign-in 与 components 单测 192 个全过，登录、注册、找回密码、验收四个 e2e 文件 40 个全过。
  - 对照：只删 `TextField.tsx` 的会让 2 个单测失败。
  - 建议：在密码为空或不合规时断言提示在 alert 里。

#### SUGGESTION（3）

- S6 标题去重可能删掉不是开头的标题（`sanitize.ts:39-40`）：前面有段落、第一个标题恰好等于页面标题时会删掉章节标题；该标题在表格单元格里时删后留下空 `th`。现在四份真实正文不受影响（各只删掉开头那一个）。可以只删正文的第一个元素。
- S7 D39 写「任意级别」与实际不符：净化后只剩 `h2`、`h3`，`h4`–`h6` 已经变成纯文字，选择器里这三项不起作用。规格「协议页面安全展示」也没有提到标题去重；归档会把规格同步到主规格，建议归档前补一句。
- S8 `e2e/support/fake-auth/state.ts:21` 的注释说版本过期、来源不允许两条「是这里定的」：真实服务有自己的文字（「请先阅读并同意最新版用户协议」「没有权限」），假服务仍不同。版本没变却返回 400 时页面会直接显示接口的文字。

#### 其余核对

- 标题去重：空正文、没有标题、空标题、标题带加粗、只是加粗段落、文字只是部分相同，都没有误删；删掉去重代码时 4 个单测失败。
- 新增的 `role="alert"` 只在提交或发验证码后出现，输入时会清掉，没有发现边打字边打断读屏的情况；没有用真实读屏软件。
- 假服务续期改为 200、提示改为与真实服务一致，与 D40 和 88909b9 的代码一致；注册仍是 201，一致。
- S1、S2 已修好；S3 不修的理由（两个对方站的 `next` 不带变化参数）本仓库无法核实，接受；D37 的 owner 确认以实现会话记录为准。

### 复查（只看 cb007c4..1d8970f）

- 时间：2026-12-25（+08:00）
- 复查的提交：1d8970f；检查者与前两次是同一个会话
- 全量检查：1d8970f 在 GitHub 上 `check`、`e2e`、`security` 全部 success：https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51797607610 （web Playwright 204 passed，home Playwright 73 passed）。下文「复查意见处理」之前写的「尚未运行」以本条为准
- 本机只跑了相关文件：`vitest run src/features/sign-in src/features/legal src/components e2e/support/fake-auth` 16 个文件、323 passed；`pnpm build` 首屏 JS 109922 B；`openspec validate add-home-site --strict` 通过
- **结果：未解决的 CRITICAL 0、WARNING 0、SUGGESTION 0**（另有 C1：已接受，转为上线前提）
- **能否归档：能**

#### C1（已接受，转为上线前提，不计入未解决的 CRITICAL）

真实登录服务还没有 `terms/agree`、`account/delete`。协调者 2026-12-25 说明：owner 知道这两个接口还没做，同意先归档并合并；部署会话已记下联调这一步，写手册时写进上线前提和上线步骤。本次在部署 change 现有文件里还搜不到这一步（手册未写），上线前请以手册为准核对。

#### 上次的意见

| 条目 | 结论 | 证据 |
|---|---|---|
| W1 重复的字段错误不通知 | 已解决 | Chromium 实测（MutationObserver）：登录、注册、找回密码连续按回车，每次都插入新的 `role="alert"` 节点；连点两次「获取验证码」（格式错误、邮箱已注册）同样。在出错的框或别的框里打字，没有新节点。去掉 `TextField` 的 `key` 有 5 个单测失败，去掉 `PasswordField` 的有 3 个失败。没有用真实读屏软件 |
| W2 `PasswordField` 的 alert 没有测试 | 已解决 | 删掉 `role="alert"`：5 failed / 196 passed，已还原 |
| S6 可能删掉不是开头的标题 | 已解决，未发现新问题 | 换回旧的查找方式有 4 个单测失败；登录服务的四份真实正文仍各只删掉开头的标题；开头有注释、外层有 `div`、完整 HTML 文档时照样删掉；开头是 `<br>` 时保留 |
| S7 D39 与实际不符、规格没提去重 | 已解决 | D39 与代码一致，规格「协议页面安全展示」已补一句，严格校验通过 |
| S8 两条提示与真实服务不同 | 已解决 | 两条与 `apps/auth` 的 `messages.ts` 一致；没有测试依赖旧文字 |

临时改动均已还原。下面「Baseline Compliance」表里 §7、§9、BR-8 三行已按本次结果更新。

## Baseline Compliance

| 基线 | 结果 |
|---|---|
| arch §1、§3 技术栈与目录（Vite、手写接口客户端、静态页无服务端检查、错误格式） | 偏离已在 design.md 登记并注明 owner 批准 2026-12-25 |
| arch §2 绿灯 | 50a799e 在 GitHub 通过 |
| arch §4 编码规范 | 通过：eslint 通过；未净化 HTML 只有 `LegalBody.tsx` 一处且内容已净化；组件不直接 `fetch` |
| arch §5 测试分层与可追溯 | 通过（S1） |
| arch §6 首屏 JS | 通过；Lighthouse 仓库没有，未度量 |
| arch §7、prod BR-9 | 通过：Cookie 实测属性正确，凭据不外泄 |
| arch §9 排除目录 | 通过 |
| prod §1 多语言、BR-8 导出 | 偏离已注明 2026-12-25 |
| prod BR-8 可删除 | 页面已实现；真实服务还删不了（C1，已接受，转为上线前提） |
| 设计基线 §2–§4 令牌与深浅色 | 通过：令牌测试与 axe |
| 设计基线 §6 状态（协议加载失败的状态码、注销说明） | 偏离已注明 2026-12-25 |
| 设计基线 §7「错误出现时通知读屏」 | 通过：1d8970f 上首次与重复提交都插入 alert 节点（W1 已解决） |
| 设计基线 §8、§10 小屏与字号 | 通过：320px、200% 字号下主页、登录、注册、找回密码、协议页无横向溢出（账号页只由 CI 的 320px e2e 覆盖） |
| 设计基线 §9 文案 | 通过；英文账号页面的偏离已注明 2026-12-25；新增文案 owner 2026-12-25 已同意（D37） |

已有证据核对：上文 8 次 GitHub 运行的提交号与 success 属实；本机 476 个单测、类型与格式检查、首屏体积复现一致。

## 检查意见处理

2026-12-25，实现会话。上面检查者的结论保持原样，复查由检查的会话来做。

| 条目 | 处理 |
|---|---|
| C1 真实服务缺 `terms/agree`、`account/delete` | 本分支不改。协调者 2026-12-25 明确接受先归档、先合并（合并不会上线）。两个接口由 `add-login-consent-and-deletion` 实现，上线前要对真实登录服务联调这两条；协调者会写进部署 change 的上线前提。 |
| W1 读屏听不到字段错误 | 已修（48b6081）：两个输入框组件的错误文字加 `role="alert"`。 |
| S1 本机联调时的地址 | 已修（154451c）：组件测试断言登录后的跳转值。只补测试，写出来即通过。 |
| S2 边缘函数运行时版本 | 已修（c773ab9）：design.md 写明必须是 `cloudfront-js-2.0`。 |
| S3 来回跳兜底按完整地址比较 | 不修：秘书和博客跳过来时，`next` 里不带每次变化的参数。 |
| S4 假服务与真实服务不一致 | 已修（787158e）：续期返回 200，续期失效和请求错误的提示文字一致。 |
| S5 协议页标题重复 | 已修（df01624）：原建议在登录服务处理，但秘书 App 直接用正文、需要自带标题，所以改在本页面去重。 |
| D37 新增文案 | owner 2026-12-25 看过截图和中英文对照，全部同意（c773ab9）。 |

本次改动的验证（本机，只跑 apps/home）：

- 改代码前 `pnpm exec vitest run`（登录、注册、协议页、假服务）：8 failed / 134 passed，失败的正是 W1、标题去重、S4 的新断言。
- 改后 `pnpm exec vitest run`：30 个文件、485 个测试通过。
- `pnpm run typecheck`、`pnpm run lint`、`pnpm run format:check`：通过。
- `pnpm run build`：首屏 JS 109856 B（gzip），上限 153600 B。
- `pnpm exec playwright test`：73 passed；之后标题选择器扩到任意级别，重跑 `legal`、`acceptance`：15 passed。
- GitHub 全量检查：本次提交**尚未运行**，等协调者推送。
- 本会话里 `superpowers:*` 技能调用报 Unknown skill，先写失败测试再改代码是手工照做的。

## 复查意见处理

2026-12-25，实现会话，针对复查提交 cb007c4。检查者的结论保持原样。

| 条目 | 处理 |
|---|---|
| C1 联调步骤 | 本分支不改。检查者没有在部署 change 里找到 `terms/agree`、`account/delete` 的联调步骤，已在回报里请协调者确认。 |
| W1 同样的字段错误再次出现不通知 | 已修（adb9bf4）：错误节点的 `key` 按提交换值，登录、注册、找回密码都接上；打字时节点不换。 |
| W2 `PasswordField` 的 alert 没有测试 | 已修（adb9bf4）：组件测试断言提示在 alert 里。删掉 `role="alert"` 后相关单测 5 个失败。 |
| S6 可能删掉不是开头的标题 | 已修（a985e66）：只看正文的第一个内容。 |
| S7 D39 与实际不符、规格没提去重 | 已修（本节所在的提交）：D39 重写，规格「协议页面安全展示」补一句。 |
| S8 两条提示与真实服务不同 | 已修（e92a5dd）：「版本过期」「没有权限」两条和注释一起改。 |

本次改动的验证（本机，只跑相关文件）：

- 改代码前：新增的 W1、S6、S8 测试按预期失败。W2 的断言只补测试，靠上面的删除实验确认有效。
- 改后 `pnpm exec vitest run src/features/sign-in src/features/legal src/components e2e/support/fake-auth`：16 个文件、323 个测试通过。
- `pnpm run typecheck`、`pnpm run lint`、`pnpm run format:check`：通过。
- `pnpm run build`：首屏 JS 109922 B（gzip），上限 153600 B。
- `pnpm exec playwright test sign-in register reset-password legal acceptance terms`：51 passed；之后只改了标题去重，重跑 `legal`、`acceptance`：15 passed。
- GitHub 全量检查：本次提交**尚未运行**，等协调者推送。


## G2

- 2026-12-25 owner 同意归档并合并（原话「可以，你来合并」），知道 `terms/agree` 和 `account/delete` 要等登录第二步。
