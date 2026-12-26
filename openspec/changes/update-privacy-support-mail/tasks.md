# Tasks

## 1. 正文定稿与发布内容

- [x] 1.1 按 owner 的决定改定草稿，填掉 QQ 邮箱保存期限（Req: 载明客服来信的处理；Verify: `drafts/` 里搜不到「待定」和 `TO BE DECIDED`）
- [x] 1.2 写客服来信、腾讯接收方和版本标签 V3.1 的失败测试，再把四份定稿放进正文目录（Req: 载明客服来信的处理、载明接收方与所在地；Verify: `make check` 通过）
- [x] 1.3 把 `LEGAL_VERSION` 改为发布日，确认晚于 `2026-12-26`（Req: 正文版本号一致；Verify: 单元与集成测试通过）
- [ ] 1.4 在运维手册写每年清一次 QQ 邮箱客服来信的步骤（Req: 载明客服来信的处理；Verify: `infra/README.md`「收信转发」一节含「已发送」「已删除」「1 年」，`make infra-check` 通过）

## 2. 发布前核对

- [ ] 2.1 按合并后的收信代码和部署配置复核每一句，不符处改正并记录（Req: 载明客服来信的处理；Verify: verification.md 列出逐项结论）

## Workflow follow-up

- 部署后读取线上两种语言的协议和版本号核对一次。
- owner 按手册每年清一次 QQ 邮箱里的来信和回信。
