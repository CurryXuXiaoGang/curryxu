# Verification: add-support-mail-forwarding

## Implementation Evidence

时间：2026-12-26；commit `cc43826`（之后只有文档提交）。

| 命令 | 结果 |
|---|---|
| `make infra-check` | 退出码 0：Python 129 通过（跳过 1 个，是基类 `test_app.TemplateTest`）；node 49/49；脚本测试 281 通过、0 失败（1686 断言）；cfn-lint、bash -n、shellcheck 通过；actionlint 未安装，跳过 |
| `openspec validate add-support-mail-forwarding --strict` | valid |
| 只读查询 `describe-stacks curryxu-com-mail` | 栈不存在（没有部署任何东西） |

`make check`（含 `make test`、lint、typecheck、build）本机没跑，按任务要求推送后在 GitHub 上跑。

评审：每个 Task 一次独立评审，问题修完后复审或并入终审；整分支终审结论为「修一处后可合并」（收信桶落在日常身份权限内），已在 `cc43826` 修复。`cc43826` 本身由主会话看过改动并重跑检查，没有再派独立评审。

### Scenario → 测试

| Requirement | 测试 |
|---|---|
| 转发内容与回复对象、收件人固定、可疑邮件不转发、同一封信只转发一次、每小时转发上限、不形成邮件循环、异常邮件不丢信、失败可知且可找回 | `infra/tests/mail_forwarder.test.js` |
| 只收客服地址的来信、来信保存期限、不影响现有发信、发信权限、告警接线 | `infra/tests/test_mail.py` |
| 部署前的保护 | `infra/tests/mail_test.sh` |
| 手册 | `infra/tests/test_readme.py` |

### 基线自检

偏离 arch.md §1（Lambda、DynamoDB、多一个邮件使用方）待维护人批准；其余见 design.md 的 Baseline Compliance。

### 只能上线后验证

1. 真实转发一封信：`ses:Recipients` 条件是否把 `To: support@` 也算收件人（算的话每次发送 AccessDenied），以及 v2 发原始邮件的权限、运行时自带 SDK 的行为。
2. SES 建规则时试写桶、试调函数能否通过；`nodejs26.x` arm64 在本区域可用。
3. QQ 邮箱是否收进收件箱；中文主题、附件、回复地址是否正常。
4. 管理员身份检查在实际登录方式下的行为；区域里是否已有别的生效规则集。
5. 告警能否经现有主题发到邮箱；退信、投诉、拒发指标是否带 `mail-flow=forward`。
6. `support+x@` 能收、`hello@` 被拒、验证码照常送达。
7. 正常来信被判 GRAY 的频率。
