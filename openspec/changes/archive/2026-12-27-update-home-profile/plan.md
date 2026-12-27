# 首页改版 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development。步骤用 `- [ ]` 勾选。

Spec: openspec/changes/archive/2026-12-27-update-home-profile/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** curryxu.com 变成 owner 的个人展示页，全站中英文，新增 `/download`。

**Architecture:** 仍是 `apps/home` 纯静态站。语言状态放 `lib/i18n`，所有路由共用一个外壳与页眉；首页内容是类型化数据，自媒体链接是一份默认为空的配置；滚动用纯 CSS。

**Tech Stack:** React 19、React Router 8、Vite 8、CSS Modules、Vitest + Testing Library、Playwright。不加新依赖。

## Global Constraints

- 绿灯 = `make check` 通过（arch.md §2）。`make check`、`make e2e` 在 GitHub 上跑：每个 Task 过评审并提交后由协调者推送，再把结果告诉会话。本机只跑相关测试。确实要在本机跑全量检查或构建镜像时：`lockf -k -t 3600 /tmp/curryxu-full-check.lock <命令>`。
- `.github/workflows/ci.yml` 只在 PR 和推 `main` 时触发：分支要有一个草稿 PR 才会跑。不合并、不发布，上线前再问 owner（design.md D16）。
- **每个 Task 提交时 `apps/home` 的全部单元测试与 e2e 都应通过**：让旧用例失效的 Task 同时改旧用例。
- 「组件里**禁止写死**色值、字号、间距、圆角，只能引用令牌。」（design.md §2.1）非 `tokens.css` 的样式文件不得出现色值与 `px` 字号。
- 字重只用 400 与 600；不加载网络字体（design.md §3）。零阴影零渐变（§4）。
- 断点 640 / 768 / 1024；最小宽度 320px 无横向滚动；可点击元素移动端按 44 × 44（design.md §7、§8）。
- 「链接……页眉与导航链接静止时不加下划线，悬停与键盘聚焦时出现下划线」（design.md §5）。新增这类样式文件要加进 `src/styles/no-hardcoded-values.test.ts` 的 `NAV_STYLES`。
- TypeScript strict，禁 `any`；组件里不写 `fetch`，禁 `dangerouslySetInnerHTML`（arch.md §4，ESLint 已设）。
- CSP 不变：`img-src 'self'`、`style-src 'self'`。不用内联 `<style>`、`style` 标签属性字符串和 `data:` 图片。
- 首屏 JS ≤ 150 KB gzip（arch.md §6，`pnpm --dir apps/home build` 会检查）。
- 不请求博客；「最近的文章」只显示占位。
- 文案照 `.superpowers/inputs/home-content.json`，不改意思。`.superpowers/inputs/` 不进 git。
- 测试名包含 Requirement 或 Scenario 的名称（arch.md §5）。
- 下文路径不带前缀的都相对 `apps/home/`。单测：`pnpm --dir apps/home exec vitest run <文件>`；e2e：`pnpm --dir apps/home exec playwright test <文件>`；类型与 lint：`pnpm --dir apps/home typecheck && pnpm --dir apps/home lint && pnpm --dir apps/home format:check`。

## Review Focus

1. 在「确认新版协议」这一步切换语言：应停在原步骤。现有 `useEntry` 会把缓存结果再应用一次、退回登录表单。（Task 2 加测试）
2. 请求还没回来就切换语言：回来的旧语言提示不显示，按钮恢复可用。（Task 2）
3. 配置里链接为空串、`http:` 或 `javascript:`：当作没配置。（Task 7）
4. 构建后小图被内联成 `data:`，线上被 CSP 拦掉而单测看不出：首页与下载页应无 CSP 违规。（Task 10）
5. 直接打开 `/#about`：内容渲染后应滚到「关于我」。（Task 5 组件测试，Task 10 e2e）

---

### Task 1: 新令牌与基线修订

- **OpenSpec tasks:** 3.1
- **Proves:** home-page / 外观与小屏可访问 / 两种外观的检查（令牌取值部分）
- **Files:** `apps/home/src/styles/tokens.css`、`apps/web/src/styles/tokens.css`（逐字节相同）、两边的 `src/styles/tokens.test.ts`、`docs/baseline/design.md`、`docs/baseline/prod.md`
- **Interfaces:** 产出令牌 `--bg-showcase`、`--text-hero`、`--text-hero-phone`、`--text-page-title`、`--text-page-title-phone`、`--text-section-phone`。

- [ ] RED：两份令牌测试的 `COLOUR_TOKENS` 加 `bg-showcase`，`EXPECTED` 浅 `#ffffff`、深 `#0f1011`，加进对比度的 `backgrounds`；非颜色断言加 `text-hero` `5.25rem`、`text-hero-phone` `2.625rem`、`text-page-title` `3.5rem`、`text-page-title-phone` `2.25rem`、`text-section-phone` `1.625rem`。两边各跑 `vitest run src/styles/tokens.test.ts`，因缺令牌失败。
- [ ] GREEN：两份 `tokens.css` 加上述令牌（深色块只加 `--bg-showcase`）。
- [ ] 改 `docs/baseline/design.md`（版本升 v1.2）：§1「克制」与 §7「动效」注明唯一例外是首页自媒体一排（可暂停、悬停与聚焦即停、尊重减少动态效果，owner 2026-12-27）；§2.3 取值表与 §2.2 登记新令牌；§3 表加首页大标题（84 / 手机 42px）、下载页标题（56 / 36px）、首页区块标题（32 / 26px）；§4 `radius-lg` 加「首页与下载页的方格、面板」；§5 顶部导航写明 curryxu.com 是博客、我的秘书、下载、账号、语言，页脚是版权、协议、回到顶部；§9 语言改为 curryxu.com 全站中英文。
- [ ] 改 `docs/baseline/prod.md`：§1 与「已确认的默认值」改为 curryxu.com 全站支持中英文、其余站不做；§3 能力地图加 `app-download`（下载入口与下载页），`home-page` 说明改为个人展示页、导航与语言。
- [ ] Verify：两边 `vitest run src/styles` 通过；`cmp apps/home/src/styles/tokens.css apps/web/src/styles/tokens.css` 无输出。
- [ ] 提交 `feat(home): 首页改版的新令牌与基线修订`

### Task 2: 全站语言状态

- **OpenSpec tasks:** 1.1、1.2
- **Proves:** home-page / 语言选择（两条）；sign-in-pages / 页面语言跟随访客选择（五条）
- **Files:** `src/lib/i18n/{detect.ts,index.tsx,useLangBound.ts,i18n.test.ts}`；`src/app/{LocalizedShell,routes,RouteError}.tsx` 及测试；`src/features/sign-in/{useEntry.ts,LoginForm,RegisterForm,ResetPasswordForm,TermsConfirm}.tsx`；`src/features/legal/LegalPage.tsx`；`src/features/home/{HomePage,AccountDeletedNotice}.tsx`；`e2e/home.spec.ts`
- **Interfaces:**
  - `detect.ts`：`STORAGE_KEY = 'lang'`；`readStoredLang(): Lang | null`（异常与其他值返回 null）；`storeLang(lang: Lang): void`（吞异常）；保留 `detectLang(nav)`。
  - `useI18n(): { lang: Lang; t: Messages; setLang(lang: Lang): void }`；初值 `readStoredLang() ?? detectLang(navigator)`。删除 `detectMessages`。
  - `useLangBound<T>(): [T | null, (next: T | null | ((prev: T | null) => T | null)) => void]`：值绑定写入时的语言；语言改变时清空；旧语言闭包写入的值读不出来。
  - `LocalizedShell({ title?: MessageKey; children })`：无 `title` 时标签页标题是 `curryxu`。首页路由也用它，`HomeError` 换成本地化的。

- [ ] RED（`i18n.test.ts`）：`选择优先于浏览器`（存 `zh`、浏览器 `en-US` → `zh`）；`浏览器禁止本地存储`（`getItem`/`setItem` 抛错，`setLang` 后 `lang` 改变且不抛）；`切换并记住`（`localStorage.lang === 'en'`、`<html lang>` 为 `en`）；`useLangBound`：切换后为 null，用切换前拿到的 setter 写入仍为 null。
- [ ] RED（组件测试，切换用测试里调 `setLang` 的按钮，页眉按钮到 Task 3 才有）：`填到一半切换`（注册页邮箱、昵称保留，服务端提示消失）；`协议页面切换`（先显示中文正文，切换后旧正文消失、请求头 `Accept-Language: en`、显示英文）；登录请求头等于所选语言；`确认协议时切换语言仍在确认页`；`请求途中切换语言`（挂起的登录请求切换后返回错误 → 无提示，按钮可用）；首页与账号注销提示随语言；`RouteError` 里 `/` 的英文行改为 `Service is temporarily unavailable…` 与 `Try again`。运行，各自失败。
- [ ] GREEN：按 Interfaces 实现；四个表单里凡以文字存下的提示（含字段错误文字）改用 `useLangBound`；`LoginForm` 按键存的字段错误不用改。`useEntry`：同一 `attempt` 的判断结果只应用一次。`LegalPage`：结果与语言一起存，语言不同视为未加载。
- [ ] 改旧 e2e：`主页内容与入口` 的 `en-US` 用例改为期望英文链接 `Blog`、`mysecretary`、`Account`（本 Task 主页词条进 `zh.ts`/`en.ts`）。
- [ ] Verify：`vitest run` 全过；`playwright test` 全过；类型与 lint 通过。
- [ ] 提交 `feat(home): 全站语言选择并记住`

### Task 3: 共用页眉、导航与页脚

- **OpenSpec tasks:** 1.3、3.3（页脚部分）
- **Proves:** home-page / 顶部导航（两条）；app-download / 下载入口（收起）；home-page / 主页内容与个人介绍 / 页脚
- **Files:** 新建 `src/app/{nav.ts,Header.tsx,Header.module.css,Header.test.tsx}`、`src/components/{useDisclosure.ts,Footer.tsx,Footer.module.css,Footer.test.tsx}`；改 `src/app/{Shell,LocalizedShell}.tsx`、`src/styles/globals.css`、字典、`src/features/home/`（删旧三入口列表）、`e2e/home.spec.ts`、`src/features/home/HomePage.test.tsx`
- **Interfaces:**
  - `nav.ts`：`type NavItem = { kind: 'link'; label: MessageKey; href: string } | { kind: 'group'; label: MessageKey; items: { label: MessageKey; description: MessageKey; href: string }[] }`；`NAV: NavItem[]` 顺序为博客（`origins.blog`）、我的秘书（`origins.secretary`）、下载组（我的秘书 → `/download`，说明「用说话就能管日程的 AI 秘书」）、账号（`/account`）。以后加一项只改这里。
  - `useDisclosure(): { open, toggle, close, buttonRef, panelRef }`：Esc 收起并把焦点还给按钮；点别处收起。按钮带 `aria-expanded`、`aria-controls`，不用 `role="menu"`，不靠悬停。
  - `Shell({ children, skipLabel, variant?: 'default' | 'showcase' })`：`showcase` 时给 `<html>` 加 `data-page="showcase"`（卸载时去掉），底色与页眉、页脚、菜单用 `--bg-showcase`；`main` 不限宽、无内边距，各区块自己套容器（左缘与站名对齐）。`/` 与 `/download` 用 `showcase`。
  - `Footer()`：`© {当年} curryxu`、`/legal/terms`、`/legal/privacy`、「回到顶部」（`#top`）。
  - 语言按钮文字：中文界面「English」，英文界面「中文」。英文导航词：`Blog`、`mysecretary`、`Download`、`Account`。

- [ ] RED：`桌面导航`（站名、两个外链、下载按钮、账号、语言按钮）；`下载入口 / 收起`；`手机菜单`（菜单内顺序：博客、我的秘书、账号、分组「下载」下的我的秘书；Esc 后焦点在菜单按钮）；页脚四项。运行失败。
- [ ] GREEN：实现；< 768px 时除站名和语言按钮外收进菜单按钮。
- [ ] 改旧用例：链接改到页眉里找；键盘顺序用例改为 跳到正文、curryxu、博客、我的秘书、下载、账号、语言。
- [ ] Verify：`vitest run`、`playwright test` 全过。
- [ ] 提交 `feat(home): 共用页眉导航与页脚`

### Task 4: 下载页与路由

- **OpenSpec tasks:** 2.1、2.2
- **Proves:** app-download / 下载入口（从导航进入）、下载页内容（三条）；home-page / 地址可直接打开
- **Files:** 新建 `src/features/download/{DownloadPage.tsx,DownloadPage.module.css,DownloadPage.test.tsx,content.ts,index.ts,app-icon.png}`、`e2e/download.spec.ts`；改 `src/app/routes.tsx`、`edge/viewer-request.js`、`edge/edge.test.ts`、`../../infra/cfn/edge.yaml`
- **Interfaces:** `APK_URL = 'https://github.com/CurryXuXiaoGang/mysecretary/releases/latest/download/mysecretary.apk'`；`content: Record<Lang, …>` 取 `home-content.json` 的 `secretary`；路由 `/download` 懒加载，标题键 `secretaryName`（我的秘书 / mysecretary）。

- [ ] RED：`edge.test.ts` 的 `PATHS` 加 `/download`；组件测试 `两个去处`（两个 href、3 个步骤）、`非 Android 设备`（那句话与两个按钮）。运行失败。
- [ ] GREEN：页面照样图两栏（≥1024px 为 7:5），图标 88px、h1 用 `--text-page-title`（<768px 用 `-phone`），安装面板 `--surface-warm` + `--radius-lg`，页脚用 `Footer`。`viewer-request.js` 的 `PAGES` 加 `'/download'`，整段抄进 `edge.yaml`。图标用 `.superpowers/inputs/app-icon.png` 去掉 PNG 的 `eXIf`、`tEXt`、`iTXt` 块后提交，`alt=""`。
- [ ] e2e：`从导航进入下载页`；`直接打开下载页`（两次 200）；`标题字号`（1280px 为 56px、375px 为 36px、字重 600）。
- [ ] Verify：`vitest run`、`playwright test e2e/download.spec.ts e2e/routing.spec.ts`；`make infra-check` 通过。
- [ ] 提交 `feat(home): 下载页`

### Task 5: 照片与个人介绍

- **OpenSpec tasks:** 3.2、3.3
- **Proves:** home-page / 主页内容与个人介绍（个人介绍、跳到关于我）、工作年限自动计算（两条）、照片不带元数据（两条）
- **Files:** `src/features/home/{HomePage.tsx,HomePage.module.css,Hero.tsx,content.ts,years.ts,years.test.ts,assets.test.ts,portrait.jpg,HomePage.test.tsx}`、`vite.config.ts`、`e2e/{home,smoke}.spec.ts`、`src/app/routes.test.tsx`
- **Interfaces:** `yearsSince(now: Date): number`（本地时间，2011-07 起的整年：`year - 2011 - (month < 6 ? 1 : 0)`，`month` 从 0 起）；`content: Record<Lang, HomeContent>`，内容照 `home-content.json`（`hello, role, bio, experience, projects, skills, certs, education`），区块文字取自样图：`更多介绍/More about me`、`在这些平台找到我/Find me on`、`最近的文章/Latest posts`、`文章即将上线/Posts coming soon`、`第一篇写好后，会出现在这里/The first one will show up here`、`关于我/About me`、`经历/Experience`、`项目经历/Projects`、`技能/Skills`、`教育/Education`、`认证/Certifications`。认证八项全放。

- [ ] RED：`years.test.ts`：2027-07-01 → 16，2027-06-30 → 15。`assets.test.ts`：`portrait.jpg` 宽高相等、≤ 102400 字节、不含 `Exif\0\0` 与 `http://ns.adobe.com/`；`src/`、`public/` 下没有 1079×1489 的图片。组件：h1 为 `你好，我是 Curry`、职位、简介含年限、照片 `alt`、两个按钮（`#about` 与秘书地址）、带 `#about` 打开时调用目标的 `scrollIntoView`。运行失败。
- [ ] GREEN：照片从原图裁成正方形（头部位置照样图）、缩到 624×624、从 Display P3 转 sRGB（`sips --matchTo '/System/Library/ColorSync/Profiles/sRGB Profile.icc'`）、去掉 APP1 与 APP13 段；处理脚本不提交。`vite.config.ts` 设 `build.assetsInlineLimit: 0`。h1 用 `--text-hero`（<768px 用 `-phone`）；照片圆形，直径 `calc(var(--space-12) * 4 + var(--space-4))`。首屏只有「更多介绍」是主按钮。
- [ ] 改旧用例：h1 `curryxu` 的断言改为新称呼。
- [ ] Verify：`vitest run`、`playwright test`、`pnpm --dir apps/home build`（体积检查通过）。
- [ ] 提交 `feat(home): 首页个人介绍与照片`

### Task 6: 文章占位与关于我

- **OpenSpec tasks:** 3.4
- **Proves:** home-page / 最近的文章占位（两条）、关于我（两条）、主页不需要登录（两条）、首页区块标题字号
- **Files:** `src/features/home/{LatestPosts.tsx,About.tsx,sections.module.css,About.test.tsx,HomePage.tsx}`、`e2e/home.spec.ts`
- **Interfaces:** `LatestPosts()`、`About()`（`<section id="about">`），从 `useI18n().lang` 取 `content`。区块标题样式类 `sectionTitle`（`--text-2xl`，<768px `--text-section-phone`，600），Task 7 复用。

- [ ] RED：占位两句；`中文内容`（经历 2 段、项目 5、技能 6、认证 8）；`英文内容与中文对应`（条数相同、`main` 里无汉字）。
- [ ] GREEN：标题层级 h2 / h3 不跳级；占位面板 `--surface-warm` + `--radius-lg`。
- [ ] e2e：`博客不可用`（拦掉 `blog.curryxu.com`，无请求发往它）；`认证服务不可用时主页照常`；区块标题 1280px 为 32px、375px 为 26px。
- [ ] Verify：`vitest run`、`playwright test e2e/home.spec.ts`。
- [ ] 提交 `feat(home): 文章占位与关于我`

### Task 7: 自媒体配置、图标与方格

- **OpenSpec tasks:** 4.1、4.5
- **Proves:** home-page / 自媒体入口（两条）
- **Files:** 新建 `src/features/home/social/{config.ts,platforms.ts,SocialRow.tsx,social.module.css,social.test.tsx}`、`social/icons/*.svg` 与 `icons/README.md`、`e2e/support/social-fixture.ts`；改 `HomePage.tsx`、`e2e/support/global-setup.ts`、`../../infra/release-web.sh`、`../../infra/tests/release_web_test.sh`
- **Interfaces:**
  - `type PlatformId = 'douyin'|'xiaohongshu'|'facebook'|'instagram'|'telegram'|'x'|'reddit'|'youtube'|'wechat'`
  - `type SocialConfig = Partial<Record<Exclude<PlatformId,'wechat'>, { url: string; handle?: string }>> & { wechat?: { qr: string; handle?: string } }`
  - `config.ts`：`defaults: SocialConfig = {}`；`socialConfig` = 有 `import.meta.env.VITE_SOCIAL_FIXTURE`（JSON）时用它，否则 `defaults`。
  - `visiblePlatforms(config): { id; name: Record<Lang,string>; icon: string; darkIcon?: string; url?: string; qr?: string; handle?: string }[]`，固定顺序如上；`url` 不以 `https://` 开头的丢掉。
  - `SocialRow({ config = socialConfig }: { config?: SocialConfig })`：没有可见项时返回 null（含标题）。
  - 平台名：抖音/Douyin、小红书/Xiaohongshu、微信公众号/WeChat，其余照原名。

- [ ] RED：`只显示配置了的平台`（给 youtube、douyin，顺序抖音在前，`target="_blank" rel="noopener"`）；`一个都没配置`；空串、`http://`、`javascript:` 当作没配置。脚本测试 `构建前清掉测试用的自媒体配置`：照「构建前清掉 VITE_*_ORIGIN」写，断言环境里没有 `VITE_SOCIAL_FIXTURE=`。运行失败（`bash infra/tests/run.sh`）。
- [ ] GREEN：本 Task 方格先静态排一行（可横向滚动）。图标从 Simple Icons（CC0-1.0，douyin 用 tiktok）复制，配色照样图 `.superpowers/inputs/mock/site-home-zh-s2.html`（design.md D18）：instagram 四色渐变写在 SVG 里，douyin 青红错位叠主体，其余 `fill` 填品牌色；douyin、x 另备主体白色版，instagram 另备紫色端调亮为 `#8A6BE8` 的深色版（D19），用 `<picture>` + `prefers-color-scheme` 切换；装饰图 `alt=""`。README 写来源网址、许可证、取用日期、商标归各平台。`release-web.sh` 的 `build()` 加 `unset VITE_SOCIAL_FIXTURE`。
- [ ] `social-fixture.ts` 导出九个平台（链接 `https://example.com/<id>`，`wechat.qr` 为 `/fixture-qr.png`，e2e 用 `page.route` 应答）；`global-setup.ts` 构建时设 `VITE_SOCIAL_FIXTURE`。
- [ ] Verify：`vitest run`、`playwright test`、`bash infra/tests/run.sh`。
- [ ] 提交 `feat(home): 自媒体入口与链接配置`

### Task 8: 滚动、暂停与减少动态效果

- **OpenSpec tasks:** 4.2、4.3
- **Proves:** home-page / 自媒体滚动可停（三条）、减少动态效果时不滚动（两条）
- **Files:** `social/{SocialRow.tsx,social.module.css,social.test.tsx}`、`src/components/useMediaQuery.ts`、字典（`暂停/Pause`、`继续/Play`）、`e2e/social.spec.ts`
- **Interfaces:** `useMediaQuery(query: string): boolean`（跟随 `change`；没有 `matchMedia` 时 false）。`looping = items.length >= 4 && !reduced`；每半段重复 `Math.ceil(12 / n)` 份，整条两半；只有第一份可读可聚焦，其余 `aria-hidden="true"` 且链接、按钮 `tabIndex={-1}`；时长 `n × 份数 × 5s`，经 CSS 变量传入（样式文件里给默认值）。

- [ ] RED（组件）：9 个平台时可聚焦项恰好 9 个、其余 `aria-hidden`；2 个时各一次、无暂停按钮；reduced 时只渲染一份、无暂停按钮。
- [ ] GREEN：CSS 动画平移 `-50%` 线性循环，通栏；暂停按钮、`:hover` 停；`:has(:focus-visible)` 时 `animation: none` 且可横向滚动；reduced 时静态、`overflow-x: auto`。
- [ ] e2e：`暂停与继续`、`悬停与键盘`（Tab 恰好停 9 次且每次在视口内）、`打开前已设置`、`打开后才设置`（`page.emulateMedia({ reducedMotion })`）。
- [ ] Verify：`vitest run`、`playwright test e2e/social.spec.ts e2e/home.spec.ts`。
- [ ] 提交 `feat(home): 自媒体滚动与暂停`

### Task 9: 公众号二维码弹窗

- **OpenSpec tasks:** 4.4
- **Proves:** home-page / 公众号二维码（四条）
- **Files:** `social/{WeChatDialog.tsx,SocialRow.tsx,social.module.css,social.test.tsx}`、字典（`关闭/Close`、说明：有名字 `用微信扫一扫，或在微信里搜「<名字>」/Scan with WeChat, or search for “<名字>” in WeChat`，无名字 `用微信扫一扫/Scan with WeChat`（D20）、二维码 `alt`）、`e2e/social.spec.ts`
- **Interfaces:** `WeChatDialog({ qr: string; handle?: string; open: boolean; onClose(): void })`，原生 `<dialog>` + `showModal()`，圆角 `--radius-lg`。公众号方格是 `<button>`。

- [ ] RED：点击打开、关闭按钮关闭、焦点回方格；有 `handle` 与没有时的两种说明；没有 `qr` 时没有该方格（jsdom 缺 `showModal` 时在测试里补桩）。
- [ ] GREEN：实现；两句新文字写进字典。
- [ ] e2e：`打开与关闭`（回车打开、Esc 关闭、焦点回原方格）。
- [ ] Verify：`vitest run`、`playwright test e2e/social.spec.ts`。
- [ ] 提交 `feat(home): 公众号二维码弹窗`

### Task 10: 整站验收

- **OpenSpec tasks:** 5.1
- **Proves:** home-page / 外观与小屏可访问（三条）
- **Files:** `e2e/{home.spec.ts,support/pages.ts}`、按发现修样式
- **Interfaces:** 复用 `expectAccessible(page, name)`。

- [ ] 写 e2e：浅深两色下 `/`、`/download`、`/no-such-page` 的底色与 axe；方格与面板底色、圆角 20px；深色下每个图标对 `#232427` ≥ 3:1；`/login` 浅色底色仍 `#F7F8F8`；320px 且根字号 16 / 32px 下无横向滚动、无重叠、Tab 焦点环；`/#about` 滚到位；`/` 与 `/download` 控制台无 CSP 违规；`切换并记住`（en-US 打开、点「中文」、刷新、去 `/login`）。
- [ ] 跑一遍，逐个修失败项（修样式，不放宽断言）。
- [ ] Verify：`pnpm --dir apps/home exec vitest run`、`playwright test`、类型与 lint 全过；推送后 GitHub 上 `make check`、`make e2e` 通过。
- [ ] 提交 `test(home): 首页改版整站验收`

**实施中追加（协调者，并入本 Task）：** 触屏横向划动自媒体这一排（home-page / 自媒体滚动可停 / 触屏划动；design.md D30）。先写失败测试；iPhone Safari 手感写进人工验收清单。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1、1.2 | 2 |
| 1.3 | 3 |
| 2.1、2.2 | 4 |
| 3.1 | 1 |
| 3.2 | 5 |
| 3.3 | 3、5 |
| 3.4 | 6 |
| 4.1、4.5 | 7 |
| 4.2、4.3 | 8 |
| 4.4 | 9 |
| 5.1 | 10 |
