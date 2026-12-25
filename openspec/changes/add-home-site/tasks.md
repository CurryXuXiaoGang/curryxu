# Tasks

## 1. 基线、骨架与门禁

- [x] 1.1 按 design.md「基线修订文本」修改 prod.md、arch.md 前端条款和设计基线（约定文件等 `add-login-service` 合并后随 `main` 合入，实施期间读 `../add-login-service/docs/contracts/login.md`）（Req: 主页内容与入口；Verify: `git diff docs/` 与修订文本逐条一致，arch.md 后端与账号条款无改动）
- [x] 1.2 建立 `apps/home` 工程并接入 `make check`、`make e2e` 和 CI（含首屏 JS 体积检查与 `pnpm audit`）（Req: 主页内容与入口；Verify: `make check` 与 `make e2e` 通过）

## 2. 主页与地址访问

- [x] 2.1 实现主页、页眉与深浅色样式（Req: 主页内容与入口、主页不需要登录、外观与小屏可访问；Verify: 组件测试与 e2e）
- [x] 2.2 实现路径改写函数、安全响应头、404 页和执行它们的 HTTPS 假站点（Req: 地址可直接打开；Verify: 函数单测与 e2e 直接访问、刷新、404 状态码）

## 3. 语言、接口与协议页

- [x] 3.1 实现语言选择与中英文字典（Req: 页面语言跟随浏览器；Verify: 单测 zh-CN、zh-TW、en-US、空值）
- [x] 3.2 实现接口客户端和按约定行为的假登录接口（Req: 失败提示在操作处可见、凭据不外泄；Verify: 单测超时、429、503、2xx、Origin，以及线上与本机两种 Cookie 属性；本机 5174 端口经代理连到假服务能登录）
- [x] 3.3 实现协议页面与 HTML 净化（Req: 协议页面安全展示；Verify: 净化单测与 e2e 恶意内容、加载失败）

## 4. 登录与跳转

- [ ] 4.1 实现 `next` 校验、已登录续期跳转和防来回跳（Req: 登录后的去向、已登录时不再要求输密码、登录不来回跳；Verify: 单测线上与本机两套地址的全部取值与状态，e2e 跨子域跳转）
- [ ] 4.2 移植登录表单和就近错误提示（Req: 邮箱密码登录、失败提示在操作处可见；Verify: 组件测试与 e2e 375×480 提示可见）
- [ ] 4.3 实现重新确认协议（Req: 重新确认新版协议；Verify: e2e 同意后回到来路、版本又更新）

## 5. 注册与找回密码

- [ ] 5.1 移植注册页（Req: 邮箱验证码注册、发送邮箱验证码、注册须同意协议、验证码前后的空白被去掉；Verify: 组件测试与 e2e）
- [ ] 5.2 移植找回密码页（Req: 用验证码重置密码、发送邮箱验证码、验证码前后的空白被去掉、已登录时不再要求输密码；Verify: 组件测试与 e2e 含已登录时显示表单）

## 6. 账号与整体验收

- [ ] 6.1 移植账号页、「修改密码」链接、退出与注销二次确认（Req: 账号页与退出、注销账号需二次确认；Verify: 组件测试与 e2e）
- [ ] 6.2 跑通全流程的外观、键盘、CSP 与凭据检查（Req: 账号页面的外观与可访问性、凭据不外泄；Verify: e2e 中 axe 0 项 serious/critical、控制台无 CSP 违规、地址与存储不含凭据）

## Workflow follow-up

- `add-login-service` 合并后把 `main` 合进本分支（带来 `docs/contracts/login.md`），重跑 `make check`、`make e2e`。
- `add-login-service` 完成后做一次真实联调（Cookie、Origin、429 文案、协议语言）。
- 部署 change 按 design.md「给部署 change 的约束」实施。
- 协议文案、删除博客代码、curryxu.com 数据导出各另开 change。
