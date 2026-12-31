# Tasks

## 1. 协议 V3.9

- [x] 1.1 写中英文断言和 V3.9 版本、日期断言（Req: 载明复盘建议的数据、载明博客互动的数据、载明使用记录、保留日历语音和反馈的披露、载明当前版本的主要变化；Verify: 换正文前新断言失败，记下条数）
- [x] 1.2 用改后全文换掉四份正文，`LEGAL_VERSION` 改为 `2027-01-01`（Req: 载明当前版本的主要变化；Verify: 两个测试文件通过，`cmp` 四份逐字相同）
- [x] 1.3 在 `infra/README.md` 加 V3.9 一段（Req: 载明当前版本的主要变化；Verify: 写明退回办法和要先退回或关掉的几样）
- [x] 1.4 运行登录服务单元测试、lint、类型检查、格式检查和 `apps/home` 协议测试并记入 verification.md（Req: 载明复盘建议的数据；Verify: 退出码 0，`openspec validate --strict` 通过）

## Workflow follow-up

- 由另一个会话做独立核对，通过后归档。
- 推送、PR、合并、发布由协调者做；发布日不是 `LEGAL_VERSION` 就先改日期。
