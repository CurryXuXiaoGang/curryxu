# Verification: update-account-page

## Implementation Evidence

时间：2026-12-28 06:53 +0800。代码 commit：`cfecfb2`（分支 `feature/update-account-page`）。之后的提交只加本文件。

### 命令与结果（本机，在 `cfecfb2` 上运行）

| 命令 | 结果 |
|---|---|
| `make check` | 退出码 0。登录服务 43 个测试文件、872 项通过；主页 43 个测试文件、801 项通过；`apps/web` 59 个文件、721 项通过；`apps/api` pytest 77 项、ruff、mypy 通过；infra-check 通过（Python 186 项，跳过 1；node 52 项；脚本测试 0 失败）；首屏 JS 126724 B（上限 153600 B） |
| `make e2e E2E_APP=home` | 退出码 0，154 项通过（只有 Chromium） |
| `openspec validate update-account-page --strict` | 通过。另有两条 INFO：归档前要先归档 `add-two-step-verification`（两处 MODIFIED 依赖它，见 design.md D27） |

`make check` 里 actionlint 本机未安装，跳过。

### GitHub 全量检查（草稿 PR #28，结果由协调者转告）

- `80aff8b`：全部通过，没有重跑。
- `cfecfb2`：全部通过，没有重跑。
- 之前推送的提交（Task 1–10 及其间的修复，到 `9d4b1e2`）也都通过。

### 评审

10 个 Task 各由未参与实现的子 Agent 评审，问题修完复审通过；整体终审没有 Critical / Important 代码问题，终审后的修复和两步验证文字改动也经过复审。最后一次措辞改动 `cfecfb2` 是协调者逐字指定的，协调者看过，没有另派评审。

### Scenario → 测试

按测试文件里出现的场景名（同时出现需求名的优先）生成，列出的是带该名字的文件。

| 能力 | Requirement | Scenario | 测试文件 |
|---|---|---|---|
| auth-service | 网页修改昵称 | 改昵称成功 | `auth/integration/nickname.test.ts` |
| auth-service | 网页修改昵称 | 同名再存一次 | `auth/integration/nickname.test.ts` |
| auth-service | 网页修改昵称 | 不合规的昵称 | `auth/integration/nickname.test.ts` |
| auth-service | 网页修改昵称 | 没有会话或协议过期 | `auth/integration/nickname.test.ts` |
| auth-service | 网页修改昵称 | 只改本人 | `auth/integration/nickname.test.ts` |
| auth-service | 凭访问令牌修改昵称 | 秘书代本人修改 | `auth/integration/nickname-sync.test.ts` |
| auth-service | 凭访问令牌修改昵称 | 秘书提交相同的昵称 | `auth/integration/nickname-sync.test.ts` |
| auth-service | 凭访问令牌修改昵称 | 条件不满足时不写 | `auth/integration/nickname-sync.test.ts` |
| auth-service | 凭访问令牌修改昵称 | 令牌无效或只带 Cookie | `auth/integration/nickname-sync.test.ts` |
| auth-service | 访问令牌带昵称修改次数 | 从未改过 | `auth/integration/migration.test.ts`、`auth/integration/session.test.ts`、`auth/unit/access-token.test.ts` |
| auth-service | 访问令牌带昵称修改次数 | 改过之后续期 | `auth/integration/session.test.ts`、`auth/unit/access-token.test.ts` |
| auth-service | 会话状态带账号页资料 | 改过密码的账号 | `auth/integration/session.test.ts` |
| auth-service | 会话状态带账号页资料 | 从未改过密码 | `auth/integration/session.test.ts` |
| auth-service | 会话状态带账号页资料 | 未登录 | `auth/integration/session.test.ts` |
| auth-service | 验证码试错次数限制 | 第 11 次 | `auth/integration/totp-login.test.ts` |
| auth-service | 验证码试错次数限制 | 重置密码后恢复 | `auth/integration/totp-login.test.ts` |
| auth-service | 网页写请求的来源校验 | 子站可续期但不能登录 | `auth/integration/origin.test.ts`、`auth/unit/origin.test.ts` |
| auth-service | 网页写请求的来源校验 | 缺失或名单外的来源 | `auth/integration/origin.test.ts` |
| auth-service | 网页写请求的来源校验 | 名单随配置变化 | `auth/integration/origin.test.ts`、`auth/unit/origin.test.ts` |
| auth-service | 网页写请求的来源校验 | App 不带 Origin | `auth/integration/origin.test.ts` |
| auth-service | 网页写请求的来源校验 | 博客不能注销账号 | `auth/integration/origin.test.ts`、`auth/unit/origin.test.ts` |
| auth-service | 网页写请求的来源校验 | 重新确认协议只接受自己的地址 | `auth/integration/terms-agree.test.ts` |
| auth-service | 网页写请求的来源校验 | 网页改昵称只接受自己的地址 | `auth/integration/nickname.test.ts` |
| legal-documents | 载明昵称两处共用 | 两处修改 | `auth/unit/legal-clauses.test.ts` |
| legal-documents | 载明昵称两处共用 | 修改次数与旧说法 | `auth/unit/legal-clauses.test.ts` |
| legal-documents | 载明设置两步验证时的输错次数 | 设置或使用两步验证 | `auth/unit/legal-clauses.test.ts` |
| sign-in-pages | 账号页名片 | 中文昵称 | `home/features/account/AccountPage.test.tsx`、`home/features/account/profile.test.ts` |
| sign-in-pages | 账号页名片 | 表情开头 | `home/features/account/AccountPage.test.tsx`、`home/features/account/profile.test.ts` |
| sign-in-pages | 账号页名片 | 没有昵称 | `home/features/account/AccountPage.test.tsx`、`home/features/account/NicknameEditor.test.tsx`、`home/features/account/profile.test.ts` |
| sign-in-pages | 账号页修改昵称 | 保存成功 | `home/e2e/account.spec.ts`、`home/e2e/support/fake-auth/server.test.ts`、`home/features/account/NicknameEditor.test.tsx`、`home/lib/auth-api/client.test.ts` |
| sign-in-pages | 账号页修改昵称 | 不合格或取消 | `home/e2e/support/fake-auth/server.test.ts`、`home/features/account/NicknameEditor.test.tsx` |
| sign-in-pages | 账号页修改昵称 | 保存失败 | `home/features/account/NicknameEditor.test.tsx`、`home/lib/auth-api/client.test.ts` |
| sign-in-pages | 账号页修改昵称 | 会话已失效 | `home/e2e/support/fake-auth/server.test.ts`、`home/features/account/NicknameEditor.test.tsx` |
| sign-in-pages | 账号页的站点入口 | 去两个站 | `home/e2e/account.spec.ts`、`home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页的站点入口 | 只用键盘 | `home/e2e/account.spec.ts` |
| sign-in-pages | 账号页的登录和安全 | 改过与没改过 | `home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页的登录和安全 | 恢复码未确认时 | `home/features/account/NicknameEditor.test.tsx`、`home/features/account/TwoStepPanel.test.tsx` |
| sign-in-pages | 账号页的登录和安全 | 确认保存后恢复 | `home/features/account/NicknameEditor.test.tsx`、`home/features/account/TwoStepPanel.test.tsx` |
| sign-in-pages | 账号页的协议状态 | 已同意当前版本 | `home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页的协议状态 | 需要重新确认 | `home/e2e/account.spec.ts`、`home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页缺少数据时的显示 | 旧版认证服务 | `home/e2e/account.spec.ts`、`home/features/account/AccountPage.test.tsx`、`home/features/account/NicknameEditor.test.tsx` |
| sign-in-pages | 账号页缺少数据时的显示 | 读取超过 1 秒 | `home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页布局与可访问性 | 电脑与手机 | `home/e2e/account.spec.ts` |
| sign-in-pages | 账号页布局与可访问性 | 小屏与无障碍 | `home/e2e/account.spec.ts` |
| sign-in-pages | 恢复码步骤说明关闭时还要用一个 | 看到说明 | `home/features/account/TwoStepPanel.test.tsx` |
| sign-in-pages | 登录时输入验证码 | 两步登录 | `home/e2e/support/fake-auth/server.test.ts`、`home/e2e/two-step.spec.ts`、`home/features/sign-in/LoginPage.test.tsx`、`home/lib/auth-api/client.test.ts` |
| sign-in-pages | 登录时输入验证码 | 验证码错误 | `home/e2e/support/fake-auth/server.test.ts`、`home/e2e/two-step.spec.ts`、`home/features/account/TwoStepPanel.test.tsx`、`home/features/sign-in/LoginPage.test.tsx` |
| sign-in-pages | 登录时输入验证码 | 英文界面 | `home/e2e/two-step.spec.ts`、`home/features/account/TwoStepPanel.test.tsx`、`home/features/sign-in/LoginPage.test.tsx` |
| sign-in-pages | 登录时输入验证码 | 验证码这一步的求助说明 | `home/features/sign-in/LoginPage.test.tsx` |
| sign-in-pages | 登录时输入验证码 | 账号页关闭步骤不显示 | `home/features/account/TwoStepPanel.test.tsx` |
| sign-in-pages | 账号页与退出 | 未登录访问账号页 | `home/e2e/account.spec.ts`、`home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页与退出 | 从账号页修改密码 | `home/e2e/account.spec.ts` |
| sign-in-pages | 账号页与退出 | 退出登录 | `home/e2e/account.spec.ts`、`home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页与退出 | 状态查询失败 | `home/e2e/account.spec.ts`、`home/features/account/AccountPage.test.tsx` |

### 基线自检

对照 design.md 的「Baseline Compliance」表：实现和表里写的一致。不加依赖；SQL 只在 repository；迁移只加可空或带默认值的列；首屏 JS 在上限内。唯一偏离是站点方格用 `radius-lg`（D18，已批准 e1861）。完整核对留给 verify 阶段。

### 没有验证到的

- iPhone Safari：没有 WebKit 测试。键盘弹出、中文输入法（含拼音未上屏时点「保存」）、长按停用链接，要靠 owner 真机验收（`acceptance.md`）。
- 上线脚本和 README 的步骤没有实际跑过。
- 已知未改：保存昵称时若返回协议过期（403），只显示一般的保存失败；保存成功后的状态刷新不等待结果。
