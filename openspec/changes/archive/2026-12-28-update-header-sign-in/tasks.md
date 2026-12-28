# Tasks

## 1. 账号入口随登录状态显示

- [x] 1.1 让页眉按登录状态显示「登录」或「账号」，先写失败的组件测试，并改 `Header.test.tsx` 受影响的断言（Req: 页眉的账号入口；Verify: `AccountEntry.test.tsx`、`Header.test.tsx` 通过）

## 2. 查询期间与后退缓存

- [x] 2.1 实现答复前占位、1 秒后显示「登录」、两种文字等宽（Req: 查询登录状态期间的账号入口；Verify: 组件测试通过）
- [x] 2.2 实现从后退缓存回来重新查询（Req: 从后退缓存回来时重新确认账号入口；Verify: 组件测试通过）

## 3. 端到端

- [x] 3.1 改 `home.spec.ts` 的主页与导航断言，以及只让 `session` 出一次故障的几处用例（Req: 主页不需要登录；Verify: 改过的 spec 文件通过）
- [x] 3.2 增加点「登录」到回首页、延迟答复不跳动、英文手机菜单的用例（Req: 页眉的账号入口；Verify: `make e2e E2E_APP=home` 通过）

## 4. 整体检查

- [x] 4.1 跑全量检查与端到端，记录改动前后的首屏 JS 体积（Req: 顶部导航；Verify: `make check`、`make e2e` 通过，输出记入 verification.md）

## Workflow follow-up

- 检查通过后直接合并，按 design.md 的 Migration Plan 发布 `release-web`（owner 已同意，不再问）。
- 请 owner 按 `owner-checklist.md` 看一遍，结论记入 verification.md 的 Human Acceptance。
