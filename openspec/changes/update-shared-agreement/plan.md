# 三站共用协议 Implementation Plan

Spec: openspec/changes/update-shared-agreement/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 把 owner 已同意的四份草稿落到登录服务，做到发布日只改一个版本常量。

**Architecture:** 正文里的发布日期写占位，`LegalService` 读入时按 `LEGAL_VERSION` 换上。内容要求由不连库的单元测试检查，接口与续期行为由集成测试检查，主页显示由主页单元测试检查。

**Tech Stack:** NestJS、TypeScript strict、Vitest、testcontainers（`postgres:16.16`）；主页 Vite + React、DOMPurify。

## Global Constraints

- 正文以 `openspec/changes/update-shared-agreement/drafts/` 四份为准，除三种日期占位外**一个字都不改**。内容检查与草稿对不上时停下来报告，不改正文、不改规格。
- 「已应用的迁移文件不得修改」（arch.md §3）；本 change 不建迁移，不新增依赖，不改接口形状。
- 登录服务测试：单元放 `apps/auth/test/unit/`，集成放 `apps/auth/test/integration/`，连真实 PostgreSQL 16.16 容器，起不来即失败不跳过（arch.md §5）。测试名带 Requirement 与 Scenario 名。
- 测试代码不得随发布日改动：当前版本一律 `import { LEGAL_VERSION }`，不写 `2026-12-31`；「旧版本」用写明的旧日期。
- 命令在仓库根目录运行；不用 `rm`；不用本机 5432 的 PostgreSQL 和 `split-pg16` 容器（测试自起 testcontainers）；构建镜像前缀 `lockf -k -t 3600 /tmp/curryxu-full-check.lock`。
- 不推送、不开 PR、不运行 AWS 命令、不改其他仓库和 worktree。全量检查由 GitHub 运行，本机只跑相关项。
- 提交用 Conventional Commits，结尾带 `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`。

## Tasks

### Task 1: 换上四份正文，发布日期只留版本常量一处

- OpenSpec tasks: 1.2、1.3（测试部分）
- Proves: legal-documents / 正文版本号一致（两个 Scenario）、中英文结构一致、正文只用约定的标记、获取协议全文、查询协议当前版本；auth-service / 邮箱验证码注册
- Files:
  - Modify: `apps/auth/src/legal/legal.service.ts`
  - Modify: `apps/auth/src/legal/content/{terms,privacy}.{zh,en}.html`（用草稿覆盖，再换占位）
  - Create: `apps/auth/test/unit/legal-content.test.ts`
  - Modify: `apps/auth/test/integration/` 下所有写死 `2026-12-23` 的文件（`git grep -n 2026-12-23 apps/auth/test`）
- Interfaces:
  - Produces: `export const LEGAL_VERSION = '2026-12-31'`
  - Produces: `export function renderLegalDocument(template: string, version: string): string`（同在 `legal.service.ts`）：`{{DATE}}`→`version`，`{{DATE_ZH}}`→`2026年12月31日`（月、日不补零），`{{DATE_EN}}`→`December 31, 2026`；全部出现处都换。`version` 不是真实存在的 `YYYY-MM-DD` 日期，或换完仍含 `{{`，抛 `Error`
  - `LegalService.getDocument` 返回换好日期的 `html`；构造时就完成替换，出错让启动失败
- RED：单元测试
  - `renderLegalDocument('{{DATE}}|{{DATE_ZH}}|{{DATE_EN}}|{{DATE}}', '2027-01-05')` 等于 `'2027-01-05|2027年1月5日|January 5, 2027|2027-01-05'`
  - 对 `'2027-1-5'`、`'2027-02-30'`、`''` 抛错；对 `renderLegalDocument('{{DATE_CN}}', '2027-01-05')` 抛错
  - 四份正文（经 `new LegalService().getDocument`）：中文含 `版本号：${LEGAL_VERSION}（V3.0）`，英文含 `Version: ${LEGAL_VERSION} (V3.0)`；生效日期为该版本对应的中/英文日期（测试里自己换算，不调用被测函数）；不含 `{{`
  - 结构：同一文件中英文的 `h1`、`p`、`tr`、`strong` 个数相等；英文版无汉字与全角字符
  - 标记：元素只在 `html head meta title style body h1 p strong table tr th td` 内，除 `lang`、`charset` 外无属性
  - 预期失败：`renderLegalDocument` 未导出、现有正文没有版本行
- GREEN：按 Interfaces 实现；`cp drafts/*.html` 到正文目录后，只把草稿里的 `2026-12-25`、`2026年12月25日`、`December 25, 2026` 换成对应占位（此前版本列表里的日期不动）
- 现有测试：`const TERMS = '2026-12-23'` 改为 `LEGAL_VERSION`，SQL 里的字面量改为参数或插值；`legal.test.ts` 删掉 SHA-256 表，改为断言接口 `html` 等于仓库原文换上当前日期（测试里用 `replaceAll` 自己换，design D20）；`register.test.ts` 补「以 `2026-12-23` 注册返回 400 且没有账号」（用例名含「旧版本号不再被接受」）
- Verify: `pnpm --dir apps/auth test && pnpm --dir apps/auth lint && pnpm --dir apps/auth typecheck` 全部通过；`for f in openspec/changes/update-shared-agreement/drafts/*.html; do diff $f apps/auth/src/legal/content/$(basename $f); done` 的差异只有日期占位行；`git grep -n 2026-12-23 apps/auth/test` 只剩「旧版本」用例
- Commit: `feat(auth): 换上三站共用的协议正文，发布日期只留版本常量一处`

### Task 2: 内容检查

- OpenSpec tasks: 2.1、2.2、2.3
- Proves: legal-documents 其余全部 ADDED Requirement 的全部 Scenario（`specs/legal-documents/spec.md`，从「载明运营者与产品名」到「不声称没有的功能」）
- Files:
  - Modify: `apps/auth/test/unit/legal-content.test.ts`
  - Modify: `apps/auth/test/integration/legal.test.ts`
- Interfaces:
  - Consumes: `LegalService.getDocument(type, language)`、`LEGAL_VERSION`
- RED：每个 Scenario 一个 `describe`/`it`，名字含 Requirement 与 Scenario 名；断言用规格里引号内的原字符串，一字不差。表格类（接收方七行四格非空、Cookie 两行、保存期限表、飞书行、GitHub 行）要定位到具体行，不能只在全文里找。集成：「时长与实际一致」用网页登录响应的两个 `Max-Age` 与隐私政策 Cookie 表对照（900 秒 ↔ 15分钟；34560000 秒 ↔ 400天）
- GREEN：只写测试。正文已在 Task 1 放好，所以新测试会直接通过；为证明测试有效，临时删掉正文里一条条款（如退款条款、Tavily 行各一次）确认对应用例失败，再用 `git checkout -- apps/auth/src/legal/content` 还原
- Verify: `pnpm --dir apps/auth test && pnpm --dir apps/auth lint` 通过；`git status --short apps/auth/src` 为空
- Commit: `test(auth): 检查协议正文必须载明和不得声称的内容`

### Task 3: 续期、主页显示和改日期步骤

- OpenSpec tasks: 1.3（README）、1.4
- Proves: legal-documents / 获取协议全文；登录服务现有行为「网页续期看协议版本、App 续期不看」
- Files:
  - Modify: `apps/auth/test/integration/terms-agree.test.ts`
  - Create: `apps/home/src/features/legal/documents.test.ts`
  - Modify: `apps/auth/README.md`（新增「发布新版协议」一节）
- Interfaces:
  - Consumes: `LEGAL_VERSION`；`sanitizeLegalHtml(html: string, pageTitle?: string): string`
- RED / GREEN：
  - 集成一例「换版本后：网页续期被拦，同意后恢复，App 续期照常」：账号 `terms_version='2026-12-23'`（上一版），网页 `refresh` 401，带 `X-Client: app` 的 `refresh` 200，网页 `terms/agree` 200，再网页 `refresh` 200。现有用例已分别覆盖「被拦」（session.test.ts「网页未同意新版协议」）和「同意后续期」（本文件第一例），这一例只补同一账号的完整过程
  - 主页单测直接读 `../auth/src/legal/content/` 四个文件（占位原样即可），标题分别为 `用户协议`、`Terms of Service`、`隐私政策`、`Privacy Policy`。断言：开头与页面同名的标题被去掉且只去掉它；净化后的纯文本等于原文 `body` 去掉该标题后的纯文本（比较前去掉全部空白）；`h1` 变 `h2` 的个数等于原 `h1` 数减一；`table`、`tr`、`th`、`td`、`p`、`strong` 个数与原文相同；每个 `table` 的父元素带 `data-table-scroll`（隐私政策 4 张，协议 0 张）。这些预期直接通过；临时从 `ALLOWED_TAGS` 去掉 `td` 确认失败后还原
  - README 写明：改 `apps/auth/src/legal/legal.service.ts` 里 `LEGAL_VERSION` 一处为发布当天日期（正文与测试不用改）→ `pnpm --dir apps/auth test` → GitHub `make check` → 部署登录服务 → 读线上两种语言的协议和版本号核对；改日期之前不要合并到 main 或部署。改协议**文字**时也必须换版本号
- 另做一次浏览器核对（不提交脚本）：用 `apps/home` 已装的 Playwright 或浏览器，在 375px 宽下打开 `/legal/privacy`，确认表格容器 `scrollWidth > clientWidth` 可横向滚动、页面本身不横向滚动；结果写进任务报告
- Verify: `pnpm --dir apps/auth test`、`pnpm --dir apps/home exec vitest run`、`pnpm --dir apps/home exec tsc --noEmit`、`pnpm --dir apps/home exec eslint .`、`pnpm --dir apps/home exec prettier --check .` 通过
- Commit: `test: 换协议版本后的续期行为与主页显示，并写明发布步骤`

### Task 4: 发布前复核与证据（主会话执行，不派子代理）

- OpenSpec tasks: 3.1
- Proves: legal-documents / 载明接收方与所在地、载明注销与保存期限
- Files: Create `openspec/changes/update-shared-agreement/verification.md`
- 内容：对照本仓库 main、秘书 `origin/main` 与 `origin/split-login-service` 的代码与部署配置逐项写结论；单列切换当天要再核对的清单；实现证据、基线自检、最终评审结果
- Verify: `openspec validate update-shared-agreement --strict` 通过
- Commit: `docs(spec): 记录协议复核与验证证据`

## Review Focus

1. 版本常量手误（`2027-1-5`、不存在的日期）应当启动失败，而不是发出坏日期 —— Task 1。
2. 占位名写错或漏换，不应把 `{{…}}` 给用户看到 —— Task 1。
3. 手机窄屏下四列表格要能横向滚动，不能撑出页面 —— Task 3。
4. 占位日期 `2026-12-31` 被提前部署上线：测试拦不住，靠 README 步骤与回报提醒 —— Task 3。
5. 上一版账号（`2026-12-23`，即线上全部账号）换版本后网页要能同意并恢复 —— Task 3。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | 规划阶段已完成（本次提交的 delta） |
| 1.2 | Task 1 |
| 1.3 | Task 1、Task 3（`make check` 一项等 GitHub） |
| 1.4 | Task 3 |
| 2.1、2.2、2.3 | Task 2 |
| 3.1 | Task 4 |
