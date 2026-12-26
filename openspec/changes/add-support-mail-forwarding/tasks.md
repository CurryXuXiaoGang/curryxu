# Tasks

## 1. 转发程序

- [x] 1.1 改写邮件头并原样保留正文（Req: 转发内容与回复对象、收件人固定、异常邮件不丢信；Verify: node --test 样本）
- [x] 1.2 实现判定、去重、上限、通知与告警（Req: 可疑邮件不转发、同一封信只转发一次、每小时转发上限、不形成邮件循环、失败可知且可找回；Verify: node --test 假依赖）

## 2. 基础设施

- [ ] 2.1 写 `curryxu-com-mail` 模板（Req: 只收客服地址的来信、来信保存期限、不影响现有发信；Verify: 模板断言与 cfn-lint）
- [ ] 2.2 把 node 测试接入 `make infra-check`（Req: 失败可知且可找回；Verify: make infra-check 输出含 node 测试）

## 3. 部署与手册

- [ ] 3.1 写 `infra/mail.sh`（Req: 部署前的保护；Verify: 脚本测试）
- [ ] 3.2 写手册一节并登记能力（Req: 失败可知且可找回；Verify: 手册断言）

## Workflow follow-up

- owner 批准后由管理员运行 `infra/mail.sh`，发测试信验证收信、回复、发信验证码三项
- owner 决定 design.md Open Questions 里的两个协议问题
