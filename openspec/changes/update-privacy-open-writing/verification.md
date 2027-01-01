# Verification: update-privacy-open-writing

## Implementation Evidence

2027-01-01。规划提交 a3adcd9、1b0a77f，实现提交 4fd7d5c（正文与断言），`infra/README.md` 与本文件在下一个提交。

| 命令 | 结果 |
|---|---|
| 换正文前（V3.10 正文）：`vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts` | 34 failed / 277 passed（共 311），失败的都是新增或改过的断言 |
| 换正文后同一命令 | 311 passed |
| 四份正文与 `.superpowers/input/after/`（含后补的「目标之间的上下级」）做 `cmp` | 逐字相同 |
| 登录服务 `vitest run test/unit`（和其他检查同时跑） | 610 passed、6 skipped，`config.test.ts` 的「进程级」准备步骤超过 60 秒 |
| 同一命令单独重跑 | 退出码 0，19 个文件，616 passed |
| 登录服务 `eslint .`、`prettier --check .`、`tsc --noEmit` | 都是退出码 0 |
| `apps/home`：`vitest run src/features/legal src/features/sign-in/TermsConfirm.test.tsx src/features/sign-in/RegisterPage.test.tsx src/components/Footer.test.tsx` | 退出码 0，6 个文件，124 passed |
| `openspec validate update-privacy-open-writing --strict` | 通过 |
| 手册测试 `python3.10 -m unittest test_readme`（infra/tests） | 14 个通过 |

`make check`、集成测试、端到端测试和构建没有运行。

实施由一个工作者完成，没有派子代理，没有任务级评审（design.md D8）。OpenSpec Verify 和 Baseline Compliance 由另一个会话做。

### 改准两句（owner 已同意）

2027-01-01。owner 原话「可以，改吧」。提交 765e4b5：审核记录的保存期限和后台能看到什么两处，中英文都改；用户协议没变。

| 命令 | 结果 |
|---|---|
| 换正文前：两个协议测试文件 | 2 failed / 309 passed：「停用以后和删除后的记录」「后台能看到什么」 |
| 换正文后同一命令 | 311 passed |
| 四份正文与 `.superpowers/input/after/` 做 `cmp` | 逐字相同 |
| 登录服务 `eslint .`、`prettier --check .`、`openspec validate update-privacy-open-writing --strict` | 通过 |

发布前查过（协调者）：线上是 V3.10（登录服务 5fa2cf1c，08:35 上线），回应 W2；`infra/README.md` 不用改。

### Scenario 到测试

用例都在 `apps/auth/test/unit/legal-clauses.test.ts`；需求名省略「载明」。

| 需求 | Scenario | 用例 |
|---|---|---|
| 当前版本的主要变化 | 隐私政策的主要变化、用户协议的主要变化 | 「载明当前版本的主要变化」的同名用例和「版本号」；版本号与历史版本另有 `legal-content.test.ts`「正文版本号一致」 |
| 博客的数据处理 | 博客说明、不隐瞒访问日志和 Cookie、写作后台读取登录标记、询问登录状态和语言、Cookie 里的标记、语言 Cookie、搜索的词怎样记录、从搜索结果页登录、外站图片、旧说法不再出现、邀请写作和举报文章的说法不再出现 | 「载明博客的数据处理：<场景名>」 |
| 博客互动的数据 | 阅读量、读者数据和评论草稿、保存期限、用途、接收方和自助途径 | 「载明博客互动的数据 > <场景名>」 |
| 博客内容谁能看到 | 评论和数量公开、不公开的部分 | 「载明博客内容谁能看到 > <场景名>」 |
| 博客内容谁能看到 | 用户文章的审核和后台能看到什么、提醒邮件里没有什么 | 「载明博客内容谁能看到：用户文章的审核 > 后台能看到什么 / 提醒邮件里没有什么」 |
| 博客作者的数据 | 作者段落、停用以后和删除后的记录 | 「载明博客作者的数据 > <场景名>」 |
| 博客作者的数据 | 谁能写和审核后公开、审核时保存什么 | 「载明博客作者的数据：谁能写和审核后公开 > 作者段 / 产品表博客行 / 审核时保存什么」 |
| 博客作者的数据 | 下架停用日志、保留文章和停用以后；主页地址和删除后的记录 | 「载明博客作者的数据：下架停用日志、保留文章、停用权限和删除后的记录」的两个用例 |
| 评论规则和作者守则 | 评论规则和违规措施、作者守则 | 「载明评论规则和作者守则 > <场景名>」 |
| 作者文章的权利 | 授权范围、退出和注销 | 「载明作者文章的权利 > <场景名>」 |
| 注销与保存期限 | 注销说明、注销通知里的用户编号、注销后保留的设置、会话、发信记录、每日卡片和排期记录、保存期限数字、日志和操作记录里的用户编号、博客的数据和作者图片 | 「载明注销与保存期限：<场景名>」 |
| 复盘建议的数据 | 保存的内容和期限、发送给 DeepSeek 的内容、协议里的同意、旧说法不再出现 | 「载明复盘建议的数据：<场景名>」 |
| 有道云笔记的数据 | 有道云笔记存什么和存多久、有道云笔记发给谁和删不掉什么 | 「载明有道云笔记的数据 > <场景名>」，另有「：笔记的编号」「：运营公司」 |
| 有道云笔记的数据 | 选文件夹 | 「载明有道云笔记的数据：选文件夹 > 存什么和存多久 / 发给网易什么」 |

## OpenSpec Verify

### 复核（最终结论）

2027-01-01，提交 7b08070，由做首次核对的同一个会话复核改动部分（没有参与实现，这一次不是新上下文）。结论：**0 条 CRITICAL、1 条 WARNING、1 条 SUGGESTION，可以归档。** 下面从「首次核对」起是 `dacd48b` 当时的记录。

| 原问题 | 处理结论 |
|---|---|
| C1 审核记录的删除条件 | 已解决：765e4b5 改了正文（owner 同意）。对照 `add-post-review` design D6、D11、「新增存储」和 `add-blog-admin` design D4：等待审核、被退回、被站长下线三种状态在撤回、下线、通过、再次提交、放弃修改、删草稿、退出、注销时，正文与规划一致 |
| W1 评论由谁审 | 未解决，不拦本次发布：协调者已请博客改评论的规划，评论打开前再核对一次 |
| W2 发布次序 | 已解决：协调者查过线上是 V3.10（登录服务 5fa2cf1c，2027-01-01 08:35 上线）；本会话没有查到线上版本 |
| S1 有道文件夹的删除条件 | 未解决：正文不改，协调者称我的秘书会把代码改成只在正文写的四种情况下删除；本会话没有核对该代码 |
| S2 后台能看到笔名和主页地址 | 已解决：765e4b5 写进第四条（二），与 `add-blog-admin`「停掉与恢复写作」「下线任何一篇文章」一致 |
| S3 Scenario 到测试对应表 | 已补（7b08070） |

- 四份正文与新的 `.superpowers/input/after/` `cmp` 无输出；与上次核对的版本相比只有隐私政策中英文这两处。
- 隐私政策两个文件换回上一版：协议两个测试文件 2 failed / 309 passed（「停用以后和删除后的记录」「后台能看到什么」）；还原后 311 passed，工作区干净。

### 首次核对

2027-01-01，新上下文（没有参与实现），核对 `origin/main` 到 `dacd48b`。结论：**1 条 CRITICAL、2 条 WARNING、3 条 SUGGESTION，没有归档。**

| 维度 | 结果 |
|---|---|
| 完整 | 任务 4/4；改动的 10 条需求都有正文和断言 |
| 正确 | 1 处正文与博客的规划和实现不符（C1） |
| 一致 | 四份正文整份替换等设计决定已照做；评论规则与博客现有规划不一致（W1） |

### CRITICAL

- **C1 审核记录的删除条件说多了。** 隐私政策第三条（三）的表，「博客的审核记录」一行（中英文，`privacy.zh.html`、`privacy.en.html` 第 113 行）：「审核记录（审核状态，提交的时间、版本和编号，没通过或下架的原因）｜您撤回提交、**下线文章**或者审核通过时删除；……」。博客的 `add-post-review`（规划 design D6，分支 `feature/add-post-review` 的 `unpublish`）下线时只删等待审核的记录；状态是「需要修改」的记录整行保留，状态、提交时间、版本、编号和原因都还在。场景：已公开的文章提交修改被退回，作者随后下线。
  处理：待定，两种办法选一种。博客在下线时把这篇文章的审核记录整行删掉，正文不用改；或者改正文这一行，要 owner 再批准。

### WARNING

- **W1 评论由谁审，博客的规划还是旧的。** 隐私政策第四条（二）「审核评论的人只有我们」、用户协议第七条（三）「含网址的评论也一样（我们自己的评论除外）」。博客的 `add-post-comments`（comment-moderation 规格和 design D28；post-comments 规格「文章作者与站点主人的评论直接发布」）仍让文章作者审自己文章下的评论，作者的评论直接发布。owner 这次明确改成只由我们审核，评论功能还没有代码。处理：评论打开之前博客先改规划和实现。
- **W2 发布次序。** 正文的历史版本写着 V3.10 在 2027-01-01 生效，退回办法也是退到 V3.10；`infra/README.md` 的 V3.11 一段没写「V3.10 没上线时先单独发 V3.10」（V3.10 那一段对 V3.9 写了）。线上现在是哪一版没有查到。处理：发布前核对线上版本。

### SUGGESTION

- **S1** 有道选的文件夹，规划里换密钥后核对不上也会清掉；正文的删除条件没写这一种（实际删得更早）。
- **S2** 博客后台「作者」一栏能看到开始写作、还没提交过文章的人的笔名和主页地址；第四条（二）列举后台能看到什么时没单独写这两项。
- **S3** 上面的 Implementation Evidence 没有 Scenario 到测试的对应表。

### 通过的项和证据

- 四份正文与改后全文 `cmp` 无输出；改前全文与 `origin/main` 逐字相同。改前改后的差异用脚本对照批准页：除版本号、标题里的版本、历史版本和「主要变化」外，没有页面之外的改动。
- 博客的其余说法对照了 `add-post-review`、`add-open-writing`、`add-profile-review`、`add-blog-admin`、`update-author-data-for-review`、`update-guest-post-display`、`add-review-reminder`、`add-post-comments` 的规划和作者数据分支的清理代码；我的秘书对照了 `add-multi-goal-links`、`choose-youdao-folder`、`add-goal-levels` 的规划。除上面列出的以外没有发现不符。
- 规格：改过的需求逐行比过主规格，去掉的行都被新说法取代；主规格里命中的旧断言（邀请、两步验证、不经审核、举报文章、「哪个目标」、V3.10）都在本次改动会替换的需求里。没有归档，主规格还没变。
- 测试：换回改前正文，`legal-clauses.test.ts`、`legal-content.test.ts` 34 failed / 277 passed；还原后 311 passed，工作区干净。
- 登录服务 `vitest run test/unit` 616 passed；`apps/home` 协议相关 124 passed；手册测试 14 个通过；登录服务 lint、typecheck、`prettier --check` 和 `openspec validate --strict` 退出码 0。
- `LEGAL_VERSION` 是 `2027-01-01`，等于当天；`infra/smoke.sh` 只查版本接口能访问，没有写死版本号。
- 提交的差异和提交说明里没有找到本机路径、账号号码、邮箱（客服邮箱和提交作者除外）和密钥；提交作者一致。

### 没有验证

线上协议版本；还没写代码的功能只对照了规划（评论、多目标、有道选文件夹、目标上下级、博客开放写作和后台）；提醒邮件实收；`make check`、集成测试、端到端测试和构建。

## Baseline Compliance

| 条款 | 结果 | 依据 |
|---|---|---|
| arch.md §2 绿灯 | 部分 | 本机跑了上面列的检查；`make check` 交给 GitHub |
| arch.md §4 代码规范 | 通过 | lint、typecheck、`prettier --check` 退出码 0 |
| arch.md §5 测试 | 通过 | 新断言对旧正文失败、对新正文通过 |
| arch.md §8 发布 | 通过（W2 已解决） | 只发登录服务，可 `rollback-auth` |
| design.md 界面规范 | 不适用 | 没有界面改动 |
