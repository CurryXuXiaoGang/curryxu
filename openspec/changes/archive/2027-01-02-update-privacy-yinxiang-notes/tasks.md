# Tasks

## 1. 协议 V3.13

- [x] 1.1 写中英文断言，改版本号和历史版本断言（Req: 载明印象笔记插件、载明接收方与所在地、载明当前版本的主要变化、载明有道云笔记的数据；Verify: 换正文前新断言失败，记下条数）
- [x] 1.2 换四份正文，`LEGAL_VERSION` 改为 `2027-01-02`（Req: 载明印象笔记插件；Verify: 两个测试文件通过，`cmp` 四份逐字相同）
- [x] 1.3 在 `infra/README.md` 加 V3.13 一段（Req: 载明当前版本的主要变化；Verify: 写明发布方式和退回办法，手册测试通过）
- [x] 1.4 运行全部检查并记入 verification.md（Req: 载明印象笔记插件；Verify: 退出码 0，`openspec validate --strict` 通过）

## Workflow follow-up

- owner 批准：已批准（2027-01-02，见 design.md 批准记录）。批准后已归档；推送、合并和发布由协调者做。
