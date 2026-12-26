# 演练 R1–R6

**要 owner 在会话里亲口同意后才运行。** 要管理员身份（`user/admin`）、区域 `ap-southeast-1`。

```sh
bash rehearsal/rehearse.sh run          # 六项同时跑
bash rehearsal/rehearse.sh run R2 R5    # 只跑几项
bash rehearsal/rehearse.sh cleanup      # 看完结果后清理，可重复运行
bash rehearsal/tests/run.sh             # 脚本自测：假 aws，不碰真实账号
```

| 项 | 试什么 | 估计 |
|---|---|---|
| R1 | 四种资源保留后移出、导入另一栈、再导回 | 5 分钟 |
| R2 | 临时规则垫着换数据库规则归属，再退回 | 5 分钟 |
| R3 | 换监听器默认证书与动作，再退回 | 10 分钟 |
| R4 | 同域名两张证书，删第一张 | 10 分钟 |
| R5 | 解析记录移出栈后由脚本接管 | 5 分钟 |
| R6 | 栈策略拒绝更新、放开 | 5 分钟 |

总共：六项同时跑约 15–20 分钟，清理约 10 分钟，合计约半小时。时间是估计，没有实跑过。

- 只建、改、删 `rehearsal-` 开头的东西；正式区域 `curryxu.com` 里只写 `rehearsal-` 开头的记录（含证书服务为这些域名写的验证记录）。
- 建过的编号记在 `rehearsal/.state/records.tsv`（不进仓库）。清理只按这份记录删。**清理前不要删这个目录。**
- 每项打印预期、实际、过没过。某项中途停下不影响别的项，照样运行 `cleanup`。
- R3 会建一个临时的公网负载均衡。费用合计不到 1 美元。
- R3 用自签证书（`rehearsal-*.example.com`，导入 ACM），因为公司网络会掐断握手里带 `curryxu.com` 的连接。不带 SNI 的握手能不能通没有试过。R4、R5 只走 AWS 接口。
