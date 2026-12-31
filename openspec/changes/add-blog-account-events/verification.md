# Verification: add-blog-account-events

## Implementation Evidence

时间：2026-12-31 ｜ 实现提交：`e832476`，接到新 main 后为 `5fdbfc5`（下表在改基之前、提交前的同一份工作区上运行）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/unit` | 19 文件、562 条通过 |
| `vitest run test/integration/{account-events,account-delete,account-delete-concurrency,nickname-sync,language,language-sync,legal-agree,totp-session}.test.ts`（排队锁） | 8 文件、143 条通过 |
| `pnpm --dir apps/home test` | 50 文件通过、1 跳过；1280 条通过、1 跳过 |
| `make e2e E2E_APP=home E2E_ARGS=e2e/account.spec.ts`（排队锁） | 22 条通过 |
| `lint`、`typecheck`（apps/auth、apps/home） | 退出码 0 |
| `openspec validate add-blog-account-events --strict` | 通过 |

未运行：`make check`（全量集成、构建、镜像检查、基础设施检查）和其余端到端。本机负载高，按任务要求交给 GitHub；分支还没推送，所以尚无结果。

改代码前的失败记录：单元 1 条失败（受众仍是秘书）；相关集成 4 个文件中 20 条失败（没有博客那条通知）；网页组件测试 2 条失败（旧文字）。「访问令牌拒收 blog-events」各条在改代码前就通过，现有校验本来就挡得住。端到端的新断言没有单独跑过改前的失败。

`apps/home` 全量测试有一次 `routes.test.tsx` 的 `/legal/terms` 用例失败（本机负载约 50）；单独重跑 18 条通过，之后全量重跑通过。

### Scenario → 测试

| Scenario | 测试 |
|---|---|
| 按目标发送账号事件：地址与受众、一边失败一边成功、一边超时、不认识的目标 | `account-events.test.ts` 同名用例 |
| 注销通知不丢失 | `account-events`「注销通知不丢失」各用例、`account-delete` |
| 通知令牌与访问令牌互不通用 | `event-token`、`access-token`、`nickname-sync`、`language-sync`、`legal-agree` |
| 通知送达后删除记录 | `account-events`「通知送达后删除记录」 |
| 通知长期失败可见（含只有博客卡住） | `account-events`、`stuck-log` |
| 注销与并发操作 | `account-delete-concurrency` |
| 注销账号需二次确认：说明写到博客的内容、手机宽度不溢出 | `AccountPage.test.tsx`、`account.spec.ts` 320px 四组 |

### 基线自检

- arch.md §3 分层：SQL 与写库仍在 `*.repository.ts`；`tokens/` 不依赖 `account-events/`。无新表、无迁移、无新依赖。
- arch.md §4：发送沿用 5 秒超时；「只有博客卡住」用例断言日志不含用户编号和令牌。
- design.md 界面基线：只换文字，样式未改；320 宽无横向溢出。
- 偏离：未用子代理执行（design.md D7，任务单要求）。

### 接到最新 main 之后

时间：2026-12-31 ｜ 基点：`origin/main` `743a17a`（含 V3.7 与主页最近的文章）｜ 运行时提交：`74fccb7`

`git rebase origin/main` 只有 `infra/README.md` 冲突，两段都保留、V3.7 在前，并改掉过时的说法。

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/unit` | 19 文件、572 条通过 |
| `pnpm --dir apps/home exec vitest run src/features/account src/app/routes.test.tsx` | 6 文件、170 条通过 |
| `lint`、`typecheck`（apps/auth、apps/home） | 退出码 0 |
| `openspec validate add-blog-account-events --strict` | 通过 |

集成和端到端改基后没有重跑，推送后由 GitHub 跑全部。

## OpenSpec Verify

待另一个会话执行。

## Baseline Compliance

待 verify 阶段。

## Human Acceptance

待定。
