# Design

## Context

- 动机见 proposal.md。接口以登录接口约定 `docs/contracts/login.md`（下称**约定**，由 `add-login-service` 放进仓库）为准；本设计只引用，不改它。约定文件在 `add-login-service` 合并后随 `main` 合入，实施期间按 `../add-login-service/docs/contracts/login.md`（相对本 worktree 根目录）只读。
- owner 于 2026-12-25 批准本规划，包括下文列出的每一处偏离基线，并决定：验证码邮件全站每 24 小时最多 200 封（约定 §11，由登录服务实现）；登录、注册、找回密码、账号和协议页中英文都做；数据导出先不做；作者两步验证等有了作者后台再做。
- `apps/web` 是 Next.js 16 博客站，账号页面用 Server Action 调「我的秘书」，令牌由站点服务端写 Cookie。新站是纯静态页面，这些服务端逻辑全部不再需要，只移植界面、文案、校验规则和样式。
- `apps/web`、`apps/api`、`deploy/` 本次不动；博客已于 2026-12-25 改由 blog 仓库发布，本仓库旧的 deploy 工作流已停用，不要重新启用；博客代码之后会删，所以 `apps/home` 不得引用 `apps/web` 的任何文件。
- 登录服务由 `add-login-service` 同时在写，本次只用假服务测试。

## Goals / Non-Goals

**Goals:** 一个可独立构建、测试的静态站点；登录跳转不成环；部署 change 拿到完整的约束清单。

**Non-Goals:** 登录服务；S3、CloudFront、域名、权限；协议文案；数据导出；手动切换语言或外观。

## Decisions

格式：决策 —— 备选 —— 理由 —— 来源 —— 依据。

- **D1 用 Vite 8 + React 19 + React Router 8（library 模式）+ TypeScript strict** —— Next.js 静态导出 —— 不需要服务端渲染，Vite 产物就是静态文件，不带用不上的服务端约定 —— 人确认（任务建议）—— 偏离基线：arch.md §1（Next.js）。
- **D2 `apps/home` 是独立的 pnpm 项目（自己的锁文件，不建 workspace）** —— 仓库级 workspace —— `apps/web` 即将删除，独立项目删起来无牵连；`packageManager` 与 `apps/web` 同为 pnpm@12.29.0 —— Agent 自定 —— arch.md §1。
- **D3 目录** `src/{app（路由与外壳）, features/{home,sign-in,account,legal}, components, lib/{auth-api,next-url,i18n}, styles}`，另有 `edge/`（给部署用的路径函数与响应头）和 `e2e/` —— 照搬 Next 目录 —— 沿用基线的分层与互引规则 —— Agent 自定 —— arch.md §3。
- **D4 手写接口客户端 `lib/auth-api/`** —— 等登录服务出 OpenAPI 再生成 —— 现在没有可生成的契约，约定就是契约。同源相对路径 `/api/...`，`credentials: 'same-origin'`，不带 `X-Client`，15 秒超时，显式带与界面一致的 `Accept-Language`，成功按任意 2xx 判断；4xx（含 429）显示接口给的 `message`，发验证码的 503 有 `message` 也照显示，其他 5xx 与超时显示本页的「服务暂时不可用」 —— Agent 自定 —— arch.md §3（生成客户端的例外条款需扩大到本站）。
- **D5 移植方式**：组件、校验规则、CSS Module、`tokens.css`、`globals.css` 复制过来改写；Server Action 换成事件处理加 `lib/auth-api` 调用。`tokens.css` 在 `apps/web` 删除前保持逐字节相同（测试守住） —— 抽共享包 —— 共享包在博客搬走后立刻没用 —— Agent 自定 —— 设计基线 §2.1。
- **D6 语言**：`navigator.languages[0]`（没有则 `navigator.language`）以 `zh` 开头或为空用中文，其余用英文；自写一个两份字典的 `lib/i18n`，不引 i18n 库；`<html lang>` 随之设置。主页固定中文；注销成功提示和 404 页跟随浏览器 —— i18next —— 两种语言几十条文案，字典加类型检查就够 —— 中英文来自任务建议（owner 已批准 2026-12-25），实现方式 Agent 自定 —— 偏离基线：prod.md §1、设计基线 §7 与 §9。
- **D7 表单错误一律放在触发按钮旁**，出现后 `scrollIntoView({block:'nearest'})`，减少动效时不带动画；字段级校验错误仍在字段下并移焦点 —— 照搬现站「表单上方」 —— owner 要求提示在手机上看得到；现站登录、注册的服务端错误在表单上方，小屏上可能在视口外 —— Agent 自定（与已审过的现站位置不同）—— 设计基线 §5 提示条「就地显示」。
- **D8 三个站的地址在构建时写入**（`VITE_HOME_ORIGIN`、`VITE_SECRETARY_ORIGIN`、`VITE_BLOG_ORIGIN`，缺省是三个线上地址；本机开发的值写在入库的 `.env.development`），主页链接和 `next` 校验都用这一份；主页不调任何接口 —— 页眉按登录态显示昵称 —— 主页保持纯静态，认证故障不影响它；不另设「开发模式」开关 —— 地址写入方式人确认（约定），变量名与缺省值 Agent 自定 —— 约定 §14。
- **D9 账号页在 `terms_required` 时仍可用**（看昵称、退出、注销） —— 强制先同意 —— 不同意新协议的人必须能离开；约定里退出和注销只要刷新令牌 —— Agent 自定 —— prod.md §4 BR-8。
- **D10 注册页打开时取一次 `termsVersion`，提交时带它**；注册或同意返回 400 后重新取版本，变了就取消勾选并提示重新阅读 —— 提交时现取 —— 现取会让用户「同意」没看过的版本；约定没有给版本过期单独的错误码 —— Agent 自定 —— 约定 §9。
- **D11 预算**：首屏 JS（gzip，含框架）≤ 150 KB，`dompurify` 随协议路由懒加载；构建后脚本检查 —— 不设预算 —— 沿用基线对首屏的数字 —— Agent 自定 —— arch.md §6。Lighthouse CI 仓库里还没有，本次不引入。
- **D12 新增两个能力 `home-page`、`sign-in-pages`**，协议页并入后者 —— 单列 `legal-pages` —— 能力数量保持小；现有 `account` 描述博客，留给删博客代码的 change —— 能力名人确认（任务建议），合并方式 Agent 自定 —— sdd-standard §2。
- **D13 约定文件只由 `add-login-service` 放进 `docs/contracts/login.md`**，本 change 只引用、不复制、不写版本号 —— 两边各存一份 —— 只有一份就不会不一致 —— 人确认（协调者 2026-12-25）—— 约定开头。
- **D14 路径改写函数和安全响应头放在 `apps/home/edge/`**，假服务执行同一份函数和响应头 —— 只在文档里描述 —— 部署 change 直接引用，且 e2e 在部署前就验证过 —— Agent 自定 —— arch.md §2。
- **D15 e2e 用正式域名跑**（按缺省线上地址构建）：本机起 HTTPS 假服务（启动时用 openssl 现生成自签证书，不入库），Chromium 以 `--host-resolver-rules=MAP * 127.0.0.1:<端口>` 加 `--no-proxy-server` 启动 —— 只用本机地址跑 —— 这样 `Domain` Cookie、`Secure`、跨子域跳转都按线上的样子验证，任何请求都出不了本机，产品代码里没有测试后门；本机地址的 `next` 校验由单测覆盖 —— Agent 自定 —— arch.md §2（测试不访问真实服务）。
- **D16 本机开发**：`pnpm --dir apps/home dev` 在 `http://localhost:5174`（端口占用即失败，5173 是秘书网页的），`/api` 默认转给 `http://localhost:4000` 的登录服务，代理不改 `Origin`；没有登录服务时在 4000 端口起假服务的 HTTP 模式代替（Cookie 不带 `Domain` 和 `Secure`）。三个地址写 localhost，跨站跳转在本机即可验证；联调时先启动主页 —— 并入 `make dev` —— `make dev` 是博客的栈 —— 端口与转发人确认（约定 §14），其余 Agent 自定 —— arch.md §2。
- **D17 已登录时 `/forgot-password` 显示表单，账号页加「修改密码」链接指过去** —— 沿用现站「已登录就跳走」 —— 现站做法会让已登录的人没法改密码 —— 人确认（协调者 2026-12-25）—— prod.md §2。
- **D18 带 `reset=1` 的 `/login` 不自动跳转** —— 仍按已登录处理 —— 已登录的人给别的邮箱重置密码后，会话还在，自动跳走就看不到「密码已重置」 —— Agent 自定，协调者确认（2026-12-25） —— 约定 §3；符合约定 §8。

以下是写实施计划时补的决定，不改变规格里的行为：

- **D19 页面之间整页跳转**，React Router 只按地址渲染页面 —— 单页内路由跳转 —— 每个页面打开时状态干净，「每次打开页面至多自动跳一次」好判断 —— Agent 自定 —— arch.md §4。
- **D20 协议版本没取到时**，点注册或「同意并继续」显示「服务暂时不可用」并重新取版本，不发请求 —— 提交时现取并直接带上 —— 与 D10 同理，版本要在用户点击前就确定 —— Agent 自定 —— 约定 §9。
- **D21 注销返回 401**（会话已在别处失效）时去登录页（带回账号页的 `next`），不显示「注销失败」 —— 当普通失败处理 —— 重试不会成功；与现站一致 —— Agent 自定 —— 约定 §5。
- **D22 404 页按请求头 `Accept-Language` 选中英文**；CloudFront Function 读不了文件，安全响应头在函数里写一份，`404.css` 的颜色写字面值，两者都由测试与 `headers.json`、`tokens.css` 比对 —— 404 页用脚本切换语言 —— 函数直接生成的响应不能指望分发的响应头策略 —— Agent 自定 —— 设计基线 §2.1（`404.css` 在构建产物之外，引用不了令牌）。
- **D23 `make e2e` 依次跑两个站**，`E2E_APP=web|home` 只跑一个；只给 `E2E_ARGS` 时仍只跑 web —— 另加 `make e2e-home` —— 保持 `make e2e` 是唯一入口，现有用法不变 —— Agent 自定 —— arch.md §2。

以下是实施中的决定，全部为 Agent 自定，不改变规格里的场景：

**工程与门禁**
- **D24** `check-size.mjs` 找不到任何脚本时判失败，并有单测；`E2E_APP` 只接受 web / home，其他值退出 2；只跑 home 时不起也不拆 compose；CI 把两站的 Playwright 报告传在一个产物里。
- **D25** 新增开发依赖 `eslint-plugin-react`（MIT），与 `apps/web` 用同一条 `react/no-danger` 规则；`lint-rules.test.ts` 在模块顶部导入 eslint 配置，使插件加载不计入单个测试的超时（超时值未改）。
- **D26** `ci.yml` 的 `check` 作业在 `make check` 前从 Docker Hub 预先下载 Node 基础镜像并改标签（计划外，协调者要求：ECR Public 匿名下载超限额）。

**假站点与边缘函数**
- **D27** e2e 由 Playwright `globalSetup` 构建并清掉 `VITE_*_ORIGIN`；404 链接文字「回到主页 / Back to home」，语言取 `Accept-Language` 第一项；「带扩展名」指以 `.字母数字` 结尾；`404.css` 同时设链接与焦点环颜色；`//` 按 `/` 处理。

**主页**
- **D28** 入口是带右箭头的整行链接，静止时无下划线；页眉只放站名；内容宽 480px；`VITE_*_ORIGIN` 为空时用缺省值；`.env.development` 的博客端口按约定为 3001。

**接口客户端与假服务**
- **D29** 2xx 但缺约定字段按失败处理；`retryAfterSeconds` 只随可显示的提示传出；字典用扁平键。
- **D30** 假服务：发码冷却与每小时上限按「邮箱 + 用途」（与秘书一致）；检查顺序为 Origin、IP 限流、业务；注册时先查昵称、密码、协议版本，再消费验证码；全站发信上限先于「已注册」和冷却，只计实际发出的邮件；会话无效时清两个 Cookie，`terms_required` 时清 `cx_access`；约定没给的提示文字自拟；注册与续期返回 201。
- 约定未写明、需和登录服务联调确认：冷却是否按用途区分、注册时的检查顺序。

**协议页**
- **D31** 除 `/` 外的路由套 `LocalizedShell`；表格在 DOM 节点上包滚动容器（字符串替换可被链接地址里的 `<table>` 利用）；滚动容器可聚焦；加载超过 1 秒显示占位；相对与 `//` 链接去掉 `href`。

**登录、确认协议、注册、找回密码、账号**
- **D32** 表单登录与同意协议后用 `replace` 跳转；30 秒兜底记住窗口内全部去向；先续期再查兜底；`parseNext` 另拒绝 `/api`、编码与大小写变体、`blob:`；续期 401 后查询失败显示表单；查询失败且有合法 `next` 时也显示「需要登录」提示。
- **D33** 邮箱格式校验与假服务同一正则（比现站严）；字段错误在编辑该字段时清除；进行中按钮显示进行文案；输入框字号 17px（避免 iOS 聚焦缩放）；危险按钮用描边。
- **D34** 确认页有「管理账号」链接；同一时间只执行一个操作；续期失败后再点会重发同意与续期。
- **D35** 倒计时按结束时刻计算；改邮箱不重置已开始的倒计时；旧邮箱的迟到回复整条丢弃；两个按钮各有自己的提示位置，发码按钮旁的失败提示在改邮箱时清除；提交进行中「获取验证码」无效；注册页有「已有账号？去登录」。
- **D36** 账号页：确认说明打开时隐藏「注销账号」入口；退出与注销成功用 `replace`，两者互斥，注销进行中「取消」无效；从后退缓存恢复时重新查询；各页 `document.title` 为「页面名 - curryxu」。
- **D37** design.md 文案表之外新增的中英文文案见 `apps/home/src/lib/i18n/{zh,en}.ts`，owner 已于 2026-12-25 看过页面截图和中英文文案对照，全部同意。

- **D38** 路由出错时显示本页语言的提示和「重试」（整页刷新），`/` 上固定中文；直接访问 `/index.html` 返回 404；切换视图后只在焦点已丢到 `body` 时移到新的 `h1`，首次打开和后退缓存恢复不移；协议页表格区域名为「表格 N / Table N」；确认页收到 401 直接回登录表单，不另加提示。
- **D39**（Agent 自定）协议页标题去重：只看净化后正文的第一个内容（元素或非空白文字，空段落也算）；它是标题（正文的 `h1`、`h2` 显示为 `h2`，或 `h3`）且去掉首尾空格后与页面标题完全相同才删。前面有其他内容、标题在表格等元素里面时都不删；正文文件不改。
- **D40**（Agent 自定）假服务在需要重新确认协议时续期，提示与续期失效相同，仍只清 `cx_access`。成功状态码只改了续期；注册保持 201，与真实服务一样。
- **D41**（Agent 自定）字段错误节点的 `key` 按提交换值（注册、找回密码里点「获取验证码」查出字段错误也算一次）；打字不换，免得反复打断读屏。

### 登录跳转的完整流程

**`next` 校验**（`lib/next-url`，纯函数，输入是 `next` 和三个站地址，返回规范化地址或空）：
1. 只取第一个 `next`；长度超过 2048 丢弃。
2. `new URL(raw)` 不带 base，相对地址和 `//host` 直接失败。
3. `username`、`password` 为空；`url.origin`（协议、域名、端口）与三个配置地址之一**全等**，不做后缀匹配。
4. 属于本站地址时，路径不是 `/login`、`/register`、`/forgot-password`，不以 `/api/` 开头。
5. 跳转用解析后的 `href`，不用原字符串（避免解析差异）。默认端口（线上的 `:443`）会被 URL 解析掉，按同一来源接受。
6. 不合法时去向是本站 `/`。

带 `reset=1` 时不查 session、不自动跳，只显示提示和表单（D18）。

**打开 `/login`**（所有自动跳转用 `location.replace`，后退键不会回到中转页）：

| `GET /api/auth/session` | 动作 |
|---|---|
| `active` | `POST /api/auth/refresh` → 2xx：跳去向；401：再查一次 session，按结果显示确认页或表单，**不再自动续期**；其他错误：显示「服务暂时不可用」与「重试」，不跳 |
| `terms_required` | 显示协议确认 →「同意并继续」→ `terms/agree` → `refresh` → 2xx 才跳去向 |
| `anonymous` | 显示表单；有合法 `next` 时显示「需要登录后才能访问该页面」 |
| 请求失败 | 显示表单，不跳 |

- 表单登录返回 `active`：两个 Cookie 已发，直接跳去向；返回 `terms_required`：进确认页。
- `/register` 打开时同样查 session：`active` 走续期跳转；`terms_required` 转到 `/login`（带 `next`）；其余显示表单。
- `/forgot-password` 不查 session，任何人都显示表单（D17）。重置成功后这个账号的会话全部失效。
- 查询超过 1 秒显示「正在检查登录状态」，避免表单一闪而过。
- `/account`：`anonymous` → `location.replace('/login?next=' + 当前页完整地址)`；`active`、`terms_required` 显示账号页。

**怎样保证不来回跳**
1. 本站每次打开页面至多自动跳一次；续期失败从不跳；`anonymous` 和确认页从不自动跳。
2. `next` 不能指向本站的登录、注册、找回密码页。
3. 约定 §8 要求对方「续期成功、重发后仍 401 就显示错误」。
4. 约定没覆盖的一种情况：对方的**续期请求本身**失败于只有对方才有的原因（例如漏了 `credentials: 'include'`），本站续期却成功，就会成环。兜底：自动跳转前在 `sessionStorage` 记下去向与时间，30 秒内同一去向第二次自动跳改为显示「已登录」和「继续前往」。正常情况下访问令牌 15 分钟才过期，不会触发。—— Agent 自定。

### 协议 HTML 的安全显示
- 用 `dompurify`（备选 `sanitize-html`：面向 Node，打进浏览器包偏大 —— Agent 自定）。白名单与现站相同：`h2 h3 p ul ol li strong em br a table thead tbody tr th td`，属性只有 `a[href]`，协议只有 `http https mailto`，关闭 `data-*` 与 `aria-*`；`script`、`style`、`title` 连内容一起丢弃；完整文档只取 `body`；`h1` 降为 `h2`。
- 净化结果是唯一进入 `dangerouslySetInnerHTML` 的值，只在一个组件里，带 eslint 例外说明。表格事后包一层可横向滚动的容器。
- 正文容器的 `lang` 用响应里的 `language`。
- 第二道防线是下面的 CSP：即使净化有漏洞，内联脚本和事件属性也不执行。

### 注销的二次确认文案

| | 中文 | 英文 |
|---|---|---|
| 标题 | 确认注销账号 | Delete your account? |
| 说明 | 这个账号在 curryxu.com、我的秘书和博客通用。注销后账号立即停用，三个站的个人数据都会清除，包括「我的秘书」里的聊天记录、任务和日历数据，此操作不可逆。充值订单和点数流水会匿名保留。 | This account is shared by curryxu.com, mysecretary and the blog. It is disabled as soon as you delete it, and your personal data on all three sites is erased, including your chats, tasks and calendar in mysecretary. This cannot be undone. Top-up orders and credit records are kept anonymously. |
| 按钮 | 取消 / 确认注销（进行中：注销中…） | Cancel / Delete account (Deleting…) |
| 成功 | 账号已注销。 | Your account has been deleted. |

### 其他新增文案（中文照搬现站的不列；英文全部是新写的，owner 已批准 2026-12-25）
- 确认页：用户协议已更新 / Terms updated；请阅读并同意新版《用户协议》和《隐私政策》后继续。/ Please read and agree to the updated Terms of Service and Privacy Policy to continue.；同意并继续 / Agree and continue
- 协议已更新，请阅读后再确认 / The terms have been updated. Please read them and confirm again.
- 已登录 / You are signed in；继续前往 / Continue；正在检查登录状态 / Checking your sign-in…
- 退出失败，请稍后重试 / Could not sign out. Please try again.；页面不存在 / Page not found
- 账号页链接：修改密码 / Change password
- 现站已有中文的英译集中在 `lib/i18n/en.ts`，G2 时由 owner 过一遍；英文里的产品名一律写 mysecretary。

### 给部署 change 的约束
1. 一个 CloudFront 分发：默认行为 → 私有 S3（OAC）；`/api/*` → 共用 ALB 上的登录服务，**与静态页同源**。
2. **路径改写用 viewer-request 的 CloudFront Function**（源码 `apps/home/edge/viewer-request.js`，只挂默认行为）：六个页面路径（含尾斜杠形式）和 `/` 改写到 `/index.html`；带扩展名的静态文件原样放行；其余直接返回状态码 404 的小 HTML（引用 `/404.css`）。
   函数运行时**必须是 `cloudfront-js-2.0`**（代码用了 `const` 和模板字符串）。部署脚本已经是这个版本。
3. **禁止配置 CloudFront 自定义错误页**：它对整个分发生效，会把 `/api` 的 403、404 换成网页。新增页面路由时必须同步改这个函数（有测试比对路由表）。
   **不要设置 `DefaultRootObject`**：`/` 由函数改写；若默认根对象先于函数生效，函数会看到 `/index.html` 并返回 404（先后顺序未在文档中确认），部署后要冒烟检查 `/`。
4. 默认行为的安全响应头（取值在 `apps/home/edge/headers.json`）：
   - `Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'`
   - `Strict-Transport-Security: max-age=31536000`
   - `X-Content-Type-Options: nosniff`
   - `X-Frame-Options: DENY`
   - `Referrer-Policy: strict-origin-when-cross-origin`
   需确认这些头也加在函数直接生成的 404 响应上。
   带扩展名但桶里不存在的文件会原样转给 S3：OAC 不给 `s3:ListBucket` 时 S3 返回 403 XML。部署要授予 `s3:ListBucket` 使其返回 404；正文仍是 S3 的错误页而不是本站 404 页，接受。
5. 缓存与转发：静态文件 `/assets/*`（文件名带哈希）`public, max-age=31536000, immutable`，`index.html`、`404.css` `no-cache`。`/api/*` 全部不缓存（公钥也不缓存，由校验方自己缓存），把全部请求头、Cookie 和查询参数转给登录服务，允许 POST 与 OPTIONS。转发全部请求头意味着 `Host` 是 `curryxu.com`，ALB 的转发规则和回源证书要对得上。
6. 按 IP 限流取 `X-Forwarded-For` 从右往左数第二个地址（最右是 CloudFront 的，再往左的可能伪造）；绕过 CloudFront 直接访问登录服务的请求一律拒绝，部署要提供区分手段（约定 §11）。
7. HTTP 跳 HTTPS；证书覆盖 `curryxu.com`；S3 桶不公开；发布时先传 `assets/`、最后传 `index.html`，旧 `assets/` 保留一段时间。
8. 旧的黑客松与 App 下载页随切换下线。
9. 发布步骤：按缺省线上地址执行 `pnpm --dir apps/home build`（不设 `VITE_*_ORIGIN`）→ `apps/home/dist/` 同步到桶 → 使 `index.html` 失效。触发和审批方式由部署 change 决定（仓库以后改私有，GitHub 的发布审批用不了）；访问 AWS 走 OIDC。

### 基线修订文本（G1 批准后由任务 1 落到文件）

**prod.md §1** 改为：
> curryxu 是 curry 的个人网站，分三个站：`curryxu.com`（个人主页与账号登录）、`blog.curryxu.com`（博客，公开阅读）、`mysecretary.curryxu.com`（我的秘书，代码在另一个仓库）。一个账号三站通用，用户协议与隐私政策共用一份，归 curryxu.com。
> 内容以简体中文为主；curryxu.com 的登录、注册、找回密码、账号和协议页支持中文与英文、跟随浏览器语言，其余页面不做多语言。（其后「个人项目」一句不变。）

**prod.md §3** 能力地图加四行：`主页 | home-page | curryxu.com 的公开主页、地址访问与外观`；`账号 | sign-in-pages | 三站通用的登录、注册、找回密码、账号、协议页面与登录跳转`；`账号 | auth-service | 账号、会话、令牌`；`账号 | legal-documents | 协议查询`（后两行替 `add-login-service` 登记）。`account` 行注明「博客旧账号页面，随博客代码迁出移除」。

**arch.md**（只改前端条款；后端、数据库、账号条款由 `add-login-service` 改）：
- §1：「前端应用框架」行注明适用于 `apps/web`（博客）；加一行 `curryxu.com（apps/home） | Vite + React Router，纯静态 | 8 / 8 | 不做服务端渲染`。AWS 表 CDN 行注明 curryxu.com 静态页放 S3 + CloudFront（部署另开 change）。
- §2：全量检查、test、typecheck、lint、build、e2e 各行加上 `apps/home`；单测命令与 `make e2e` 说明加 `apps/home`。
- §3：目录树加 `apps/home/`；前端段落加一段：`apps/home` 按 `app / features / components / lib / styles` 组织；接口调用经手写的 `lib/auth-api/`（契约见 `docs/contracts/login.md`）；静态站没有服务端页面检查，权限由接口服务端执行，页面在确认登录状态前不渲染账号内容。
- §5：端到端位置加 `apps/home/e2e/`。§6：首屏 JS 预算行扩到 curryxu.com 的页面。

**docs/baseline/design.md**：§2.1 真源加 `apps/home/src/styles/tokens.css`（与博客那份保持一致）；§6「删除个人数据 / 注销账号」一行的「说明后果与 30 天的删除期」改为「说明后果与数据何时删除」；§7「语言」改为「`<html lang>` 与界面语言一致」；§9「简体中文」后注明 curryxu.com 账号页面另有英文。

## Baseline Compliance

下表的每一处偏离基线，owner 均已批准（2026-12-25）。

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch §1 前端框架 React 19、TS strict、pnpm | 照用 | 否 |
| arch §1 Next.js | Vite + React Router | **偏离基线：arch.md §1**，D1；修订文本见上 |
| arch §2 绿灯 `make check` / `make e2e` | `apps/home` 接入两者和 CI | 否（命令说明随任务 1 更新） |
| arch §3 目录与 features 互引 | D3 | 否 |
| arch §3 生成的接口客户端 | 手写 `lib/auth-api/` | **偏离基线：arch.md §3**，D4 |
| arch §3 受保护页面服务端检查 | 页面无数据，接口服务端校验 | **偏离基线：arch.md §3**，静态站没有页面服务端 |
| arch §3 错误用 problem+json | 按约定 §11 的 `{statusCode,message,retryAfterSeconds}` | **偏离基线：arch.md §3**（后端条款，由 `add-login-service` 修订） |
| arch §4 TS 规范（禁 any、组件内不 fetch、不用未净化 HTML） | eslint 规则照搬 | 否 |
| arch §5 测试分层、可追溯、a11y | 见 Test Strategy | 否 |
| arch §6 首屏 JS | D11 | 否 |
| arch §6 Lighthouse ≥ 90 | 仓库无 Lighthouse CI | 本次不度量（建议值） |
| arch §7 令牌在 HttpOnly Cookie、校验来源 | Cookie 全由登录服务发；页面不接触令牌 | 账号条款由 `add-login-service` 修订（约定里刷新 Cookie 是 `SameSite=Strict`） |
| arch §7 依赖说明与扫描 | proposal 列出；CI 对 `apps/home` 跑 `pnpm audit` | 否 |
| arch §9 排除目录 | tsconfig、vitest、eslint、prettier 都排除 | 否 |
| prod §1 不做多语言 | D6 | **偏离基线：prod.md §1**，owner 已批准（2026-12-25） |
| prod §4 BR-8 可导出、可删除 | 可删除（注销时立即清除）；账号数据只有邮箱和昵称，账号页显示昵称（没有昵称时显示邮箱） | **偏离基线：prod.md §4 BR-8**，导出按 owner 之前的决定「先不做」 |
| prod §4 BR-9 | 地址、存储、控制台不含凭据 | 否 |
| prod §8 AC-2 | 未登录访问账号页有场景；没有「已登录但无权」的页面 | 否 |
| prod §8 AC-3 / AC-6 | 失败提示、重试、保留输入、加载与错误状态 | 否 |
| prod §8 AC-1 / AC-4 / AC-5 导出 | 无内容展示、无计费功能；导出见上 | 不适用 |
| 设计基线 §2–§4 令牌、深浅色 | 复制 `tokens.css`，保留「不写死值」测试 | 否 |
| 设计基线 §6 404 状态码与页面一致 | CloudFront Function 返回 404 | 否 |
| 设计基线 §6 协议加载失败的 5xx 状态码 | 静态页状态码是 200，页内提示加重试 | **偏离基线：设计基线 §6**，客户端请求无法改页面状态码 |
| 设计基线 §6 注销说明 30 天 | 文案写「都会清除」，不写 30 天 | **偏离基线：设计基线 §6**：隐私政策承诺注销时清除，owner 批准过立即清除；随本次修订该条 |
| 设计基线 §7、§8 可访问性、320px | 规格场景与 axe | 否（`lang` 见 D6） |
| 设计基线 §9 简体中文 | 账号页面另有英文 | **偏离基线：设计基线 §9**，D6 |

## Risks / Trade-offs

- [假服务与真登录服务行为不一致] → 假服务按约定逐条实现并单测；Workflow follow-up 要求联调。
- [`add-login-service` 先合并，本 change 后合并，两边都改 `Makefile`、`ci.yml`、`arch.md`] → 由本 change 合入最新 `main` 后解决冲突，两边的检查项都保留，解决后重跑 `make check`、`make e2e`；`docs/contracts/login.md` 也随那次合并进来。
- [`cx_access` 带 `Domain=curryxu.com`，会发给所有子域] → 只把子域指向自己的服务；以后挂第三方子域前要重新评估。
- [静态页不能按登录态做服务端跳转，账号页有一瞬间空白] → 超过 1 秒显示检查中。
- [退出依赖登录服务：Cookie 是 HttpOnly，页面自己删不掉] → 失败时明确提示可重试。现站的「服务不可用也能退出」做不到了。
- [`next` 可带任意路径到三个域名] → 这三个站不得有无校验的二次跳转。
- [上线顺序第 1 步后旧 App 下载页就没了，第 3 步才装新 App] → owner 已知，App 可从 GitHub Releases 下载。

## Migration Plan

没有用户数据要迁移。新站与 `apps/web` 并存；curryxu.com 旧页面由部署 change 切换下线，回滚即把分发指回旧源。

## Test Strategy

| 层 | 工具与位置 | 证明 |
|---|---|---|
| 单元与组件 | Vitest + Testing Library，`apps/home/src/**/*.test.ts(x)` | `next` 校验全部取值（线上与本机两套地址）；语言选择；校验与验证码去空白；接口客户端的超时、429、503、2xx；净化白名单；跳转状态机（含 30 秒兜底与 `reset=1`）；`viewer-request.js` 与路由表一致；假服务符合约定；令牌与写死值检查 |
| 端到端 | Playwright，`apps/home/e2e/`，D15 的假服务 | `home-page` 全部场景；`sign-in-pages` 的主路径、跨子域跳转、Cookie、Origin、404 状态、CSP 下运行（控制台无违规） |
| 可访问性 | axe（随 e2e） | 两个能力的外观与可访问性场景 |
| 产物检查 | `apps/home/scripts/` 由 `make check` 调用 | 首屏 JS ≤ 150 KB |
| 安全 | CI：`pnpm audit`、gitleaks | 依赖与密钥 |

每个 Scenario 至少一个测试，测试名含 Requirement 名。「两种外观与小屏」「地址与控制台」这类跨页面场景放端到端。

## Open Questions

- 主页要不要放备案号之类的页脚信息：本次不放。
