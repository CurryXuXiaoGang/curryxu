# Spec Delta

## REMOVED Requirements

### Requirement: 接入共用负载均衡不影响「我的秘书」
**Reason**: 博客已由 blog 仓库发布（本仓库的 `deploy` 工作流已停用），那边有同名规格并随博客的改动更新；本仓库再保留一份会成为第二个说法。它要求的「默认动作保持不变」在本次之后也不成立。
**Migration**: 以 blog 仓库的 `site-deployment` 规格为准；「不影响其他站点」由本仓库的 `shared-infrastructure` 与 `curryxu-com-deployment` 覆盖。`site-deployment` 其余条款同样描述已搬走的博客，另开清理 change 处理。
