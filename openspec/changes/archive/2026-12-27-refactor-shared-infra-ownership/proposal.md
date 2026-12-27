# Proposal

## Why

数据库、负载均衡、发信等三站共用的东西放在秘书的栈里。owner 决定全部分干净：停掉或改动秘书，不影响别站。

## What Changes

- 共用资源留在原栈，模板和脚本改归本仓库
- 秘书自己的资源搬到新栈
- 443 默认证书与动作改为中性

## Capabilities

### New Capabilities

- `shared-infrastructure`

### Modified Capabilities

- `curryxu-com-deployment`
- `site-deployment`：删一条

## Impact

- 用户可见行为：按 IP 直连得 404
- 数据与内容兼容：数据不动
- 性能：无
- 安全与隐私：共用栈加更新锁
- 可访问性：无
- 可观测性：无
- 构建、部署与运维：切换时段秘书停发版
- 项目基线追加的条目：arch.md 记归属

## Non-goals

不改物理名字和栈名；不换账号。
