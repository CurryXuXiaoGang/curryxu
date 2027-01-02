# Tasks

## 1. 协议 V3.14 与注销提示

- [x] 1.1 写中英文断言，改版本号、历史版本和注销提示断言（Req: 载明博客关注作者的数据、载明备份里已删除数据的保留时间、注销账号需二次确认；Verify: 换正文前新断言失败，记下条数）
- [x] 1.2 换四份正文，`LEGAL_VERSION` 改为 `2027-01-03`，改中英文注销提示（Req: 载明博客关注作者的数据；Verify: 三个测试文件通过，`cmp` 四份逐字相同）
- [x] 1.3 在 `infra/README.md` 加 V3.14 一段（Req: 载明当前版本的主要变化；Verify: 写明发布方式和退回办法，手册测试通过）
- [x] 1.4 修管理页面测试里偶尔失败的标题断言（Req: 无规格变化，见 design.md D7；Verify: 该文件连跑 20 遍都通过）
- [x] 1.5 运行全部检查并记入 verification.md（Req: 载明博客关注作者的数据；Verify: 退出码 0，`openspec validate --strict` 通过）

## Workflow follow-up

- owner 批准原文：已批准（见 design.md 批准记录）。推送、合并、发布、核对和归档由协调者安排。
