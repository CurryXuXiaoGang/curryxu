# Tasks

## 1. 公众号新图

- [x] 1.1 把公众号图片用例的 SHA-256 改成新图并确认失败，再原样拷入新图（Req: 线上的自媒体平台；Verify: `social.test.tsx` 通过，`shasum -a 256` 与 plan 一致）

## 2. 小红书国内版与英文名

- [x] 2.1 先改单元用例里的链接和英文名并确认失败，再改 `defaults` 与平台表（Req: 线上的自媒体平台、自媒体入口；Verify: `social.test.tsx` 通过，`git grep` 在 `apps/home/src` 里找不到 `rednote.com` 与 `'Xiaohongshu'`）

## 3. 视频号

- [x] 3.1 端到端假配置用视频号换掉 Reddit，改相应断言、增加视频号用例并确认失败（Req: 公众号二维码、弹窗里的公众号名字不断行；Verify: `social.spec.ts` 因没有视频号方格而失败）
- [x] 3.2 按 TDD 增加平台、图标与来源说明、图片和缺省配置（Req: 自媒体入口、线上的自媒体平台；Verify: `social.test.tsx` 通过）
- [x] 3.3 按 TDD 让二维码弹窗按平台显示标题和图片、焦点回到点开的方格（Req: 公众号二维码；Verify: `social.test.tsx` 与 `make e2e E2E_APP=home` 的 `social.spec.ts`、`home.spec.ts` 通过）

## 5. 认证清单（实施中途并入，排在整体检查之前做）

- [x] 5.1 先改 `About.test.tsx` 并确认失败，再在认证清单里 Azure 数据基础的上一行加 Azure AI 工程师（Req: 关于我；Verify: `About.test.tsx` 通过）

## 4. 整体检查

- [x] 4.1 推分支、开草稿 PR，让 GitHub 跑全量检查与端到端，结果写进 verification.md（Req: 线上的自媒体平台；Verify: PR 的 `check`、`e2e`、`security` 与 `sdd-check` 全部通过）

## Workflow follow-up

- 检查通过后按 design.md 的 Migration Plan 合并并发布 `release-web`（owner 已同意，不发登录服务）。
- 请 owner 按 `owner-checklist.md` 在手机上试，结论记入 verification.md 的 Human Acceptance。
