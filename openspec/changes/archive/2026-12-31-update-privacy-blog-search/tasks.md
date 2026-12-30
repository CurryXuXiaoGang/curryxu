# Tasks

## 1. 协议 V3.5 说明博客搜索的词

- [x] 1.1 在单元测试里加新场景的中英文断言和 V3.5 版本断言（Req: 载明博客的数据处理；Verify: 改正文前运行，新断言失败）
- [x] 1.2 用改后全文换掉四份正文并把 `LEGAL_VERSION` 改为 `2026-12-31`（Req: 载明访问日志记录网址、载明当前版本的主要变化；Verify: 单元测试通过，`cmp` 四份逐字相同）
- [x] 1.3 在 `infra/README.md` 加 V3.5 一段、补 V3.4 上线时间，订正 `docs/contracts/login.md` 第 7 版状态（Req: 载明当前版本的主要变化；Verify: grep 到新文字，「尚未发布上线」不再出现）

## 2. 整体检查

- [x] 2.1 运行登录服务单元测试、lint、类型检查、格式检查并记入 verification.md（Req: 载明访问日志记录网址；Verify: 命令退出码 0）

## Workflow follow-up

- 由没参与的会话核对，通过后再归档。
- 推送、PR、合并、发布由协调者做；发布日不是 `LEGAL_VERSION` 就先改日期。
