# Verification: update-latest-posts-language

## Implementation Evidence

时间：2026-12-31。代码 commit：`c24c1bb`（以下命令都在这个提交上跑）。

### 提交
| 提交 | 内容 |
|---|---|
| `911fafa` | 规划（owner 批准） |
| `a473652` | 文章端到端用例在 WebKit 上跑 |
| `9186e7c` | 取文章按界面语言筛选和回退 |
| `509bf51` | 主页按界面语言分开列 |
| `c24c1bb` | 恢复时立刻中止在途的文章请求 |

### 命令与结果
| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home lint` | 退出码 0 |
| `pnpm --dir apps/home format:check` | 退出码 0 |
| `pnpm --dir apps/home typecheck` | 退出码 0 |
| `pnpm --dir apps/home test` | 1308 passed，1 skipped |
| `pnpm --dir apps/home build` | 退出码 0；首屏 JS 124788 B（上限 153600 B） |
| `make e2e`（全部用例，排队锁） | 退出码 0；352 passed，1 skipped（WebKit 上的划动用例，依赖 Chromium 调试协议） |
| `make check` | **本机没跑，由 GitHub 的检查证明**（本机排队锁上任务多，协调者决定） |

### Scenario → 测试
缩写：单元 = `lib/blog-posts/index.test.ts`，组件 = `features/home/LatestPosts.test.tsx`，端到端 = `e2e/posts.spec.ts`（Chromium 与 WebKit）。

| Requirement / Scenario | 测试 |
|---|---|
| 按界面语言列出 / 两种界面各列各的、混着两种语言、不认识的语言 | 单元「文章按界面语言列出」；组件「两种界面各列各的」；端到端「按界面语言列出」 |
| 列另一种 / 两个方向 | 组件「英文界面只有中文文章」「中文界面只有英文文章」；端到端「没有本语言文章时列另一种」 |
| 列另一种 / 旧博客接口 | 单元、组件、端到端各有「旧博客接口」 |
| 切换语言换文章 / 切过去再切回来、马上切回来 | 组件「切换语言换文章」；端到端「切过去再切回来」 |
| 向博客取文章 / 请求的样子、本语言为空、切换语言、指向别处 | 单元；端到端「向博客取文章」 |
| 最近的文章列表 / 全部 | 端到端「最近的文章列表」 |
| 还没有文章 / 两个 | 组件、端到端「空列表」 |
| 等待 / 慢于一秒、一直不答复、两次都慢 | 单元、组件「等待博客时」；端到端「两次都慢」等 |
| 取不到 / 全部 | 单元、组件「取不到文章时」；端到端「还没有文章与取不到」「第二条请求失败」 |
| 高度不变 / 四种情况、直接打开关于我 | 端到端「文章区高度不变」（中英文） |
| 下线消失 / 刷新、返回、重取失败 | 端到端「下线后刷新」；`e2e/posts-restore.spec.ts`（仅 Chromium）；组件 |
| 下线消失 / 返回后再切换语言 | 组件「恢复后的另一种语言」 |

### 任务级评审（独立子代理，只读）
- Task 1、2：符合规格，无 Critical / Important。
- Task 3：查出 1 条 Important（恢复时在途的旧请求没有立即中止，晚到的结果会当成确认过的列表），`c24c1bb` 修复，先有失败测试，复审通过。
- 没改的小问题：WebKit 转发件把任何转发错误都当请求被掐掉；`HomePage.test.tsx` 只等一个宏任务；「账号语言在打开后才到」用例实际走点击路径；「旧博客接口」端到端里有一处多余的 `0 +`；没有用例覆盖站内返回主页后的监听顺序。
- 整分支终审没有做：独立核对由协调者另行安排。

### 截图
`.superpowers/shots/update-latest-posts-language/`（不进仓库）：375 与 1280 × 浅色与深色 × 中英文 8 张（英文界面为回退状态），另有 `each-zh-375-light.png`、`each-en-375-light.png`（各列各的）。

### 基线自检
| 条款 | 依据 |
|---|---|
| arch.md §3 目录 | 取数在 `lib/blog-posts`，组件不直接 `fetch` |
| arch.md §4 | 类型检查、lint 通过；两次请求共用 8 秒超时（单元「两次都慢」）；无 `any` |
| arch.md §4 依赖、§7 | `package.json`、锁文件、`apps/auth`、`infra` 无改动；请求不带 Cookie（端到端「请求的样子」） |
| arch.md §5 | 上面的对照表 |
| arch.md §6 | 构建体积检查通过 |
| 设计基线 §2 | 样式文件无改动 |
| 设计基线 §6、§7 | 超过 1 秒才出骨架；按篇声明 `lang`；axe 与横向滚动用例通过 |
