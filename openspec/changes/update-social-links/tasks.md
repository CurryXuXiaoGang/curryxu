# Tasks

## 1. 线上账号

- [x] 1.1 改写「缺省配置是空的」用例为核对 8 个平台、地址、二维码、公众号名字与没有 Reddit，先确认失败（Req: 线上的自媒体账号；Verify: `social.test.tsx` 该用例失败在缺省配置为空）
- [x] 1.2 拷入二维码图片并填写 `defaults`（Req: 线上的自媒体账号；Verify: SHA-256 与 design.md 一致，`social.test.tsx` 通过；不带测试变量构建后 `dist/assets/wechat-qr-*.png` 与源图相同）
- [x] 1.3 改无链接构建传 `{}`，更新 `global-setup.ts` 与 `no-links-dist.ts` 的注释（Req: 自媒体入口；Verify: `no-links.spec.ts` 通过）

## 2. 图标按需加载

- [x] 2.1 实现整排接近屏幕时才给图标地址（含深色版），先写失败的组件测试（Req: 自媒体图标按需加载；Verify: `social.test.tsx` 通过）
- [x] 2.2 增加三个端到端用例，并让 `home.spec.ts` 的图标用例先滚到这一排（Req: 自媒体图标按需加载；Verify: `make e2e E2E_APP=home` 通过）

## 3. 名字不断行

- [x] 3.1 给端到端假配置的公众号填名字，同步改 `social.spec.ts`、`home.spec.ts` 里受影响的断言（Req: 弹窗里的公众号名字不断行；Verify: 现有端到端用例通过）
- [x] 3.2 增加不断行与不溢出的端到端用例并确认先失败，再让引号连名字成为一个整体（Req: 弹窗里的公众号名字不断行；Verify: 新用例通过，`social.test.tsx` 的弹窗说明用例仍通过）

## 4. 整体检查

- [x] 4.1 推分支、开草稿 PR，让 GitHub 跑全量检查与端到端，结果写进 verification.md（Req: 线上的自媒体账号；Verify: PR 的 `check`、`e2e`、`security` 与 `sdd-check` 全部通过）

## Workflow follow-up

- 经 owner 同意后按 design.md 的 Migration Plan 发布 `release-web`，赶在两步验证的分支合进 `main` 之前。
- owner 按 `owner-checklist.md` 在 iPhone Safari 上试，结论记入 verification.md 的 Human Acceptance。
