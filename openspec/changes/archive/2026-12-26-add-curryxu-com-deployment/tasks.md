# Tasks

开始前提：除下面两条外现在就能做。2.4 要等 `add-home-site`、3.4 要等 `add-login-service` 合并到 `main` 并合入本分支。上线另要求 `add-login-consent-and-deletion` 也已合并。实施次序见 plan.md。

## 1. 目录与门禁

- [x] 1.1 修订 arch.md（目录 `infra/`、发布方式、命令表、CDN 与成本说明）和 prod.md 能力地图（Req: 只有 owner 手动从 main 能发布；Verify: `git diff docs/` 与 design 的 Baseline Compliance 逐条一致）
- [x] 1.2 建立 `infra/` 公共函数、假 AWS 测试框架和 `make infra-check` 并接入 `make check`（Req: 不影响秘书与博客；Verify: `make check` 通过，`deploy/` 无改动）

## 2. 基础设施

- [x] 2.1 编写 `base` 栈与部署脚本，含两条监听器规则、快照与优先级检查（Req: 接口与页面同源且只经 CDN、不影响秘书与博客、本机部署身份不能提权；Verify: 模板断言含角色带边界且权限在边界内，脚本测试含优先级占用）
- [x] 2.2 编写 `edge` 栈与部署脚本（Req: 静态页面经 HTTPS 提供、接口与页面同源且只经 CDN；Verify: 模板断言含 TLS 版本、响应头取值与 `/api` 函数不给 `headers.host` 赋值）
- [x] 2.3 编写密钥生成与分步更换脚本（Req: 密钥可更换且不外泄；Verify: 脚本测试含两次运行、输出不含密钥、各更换步骤）
- [x] 2.4 在 `edge` 栈挂静态页路径函数，前提是 `add-home-site` 已合并（Req: 静态页面经 HTTPS 提供；Verify: 内联函数与响应头同 `apps/home/edge/` 逐项比对）

## 3. 发布与回滚

- [x] 3.1 编写 `migrate`、`app` 两栈和登录服务发布、回滚脚本（Req: 登录服务发布失败保留旧版本、可回滚到以前的版本；Verify: 脚本测试覆盖 design D9 每步失败，模板断言含断路器）
- [x] 3.2 编写静态页发布、回滚脚本（Req: 静态发布不使旧页面失效、可回滚到以前的版本；Verify: 脚本测试断言上传顺序、缓存头、无删除、版本不存在）
- [x] 3.3 编写 `ci` 栈与手动发布工作流（Req: 只有 owner 手动从 main 能发布、本机部署身份不能提权；Verify: 工作流与 IAM 断言（角色带边界）、actionlint、版本号不符时失败）
- [x] 3.4 增加登录服务镜像的主机名覆盖检查，前提是 `add-login-service` 已合并（Req: 登录服务发布失败保留旧版本；Verify: `make infra-check` 中该项通过，改错监听地址时失败）

## 4. 观测与线上检查

- [x] 4.1 在 `base` 栈加告警、指标过滤器与预算（Req: 故障告警发给 owner；Verify: 模板断言阈值与过滤模式）
- [x] 4.2 编写线上检查脚本并接到工作流的 `smoke` 动作（Req: 线上检查在 GitHub Actions 里运行、静态页面经 HTTPS 提供、接口与页面同源且只经 CDN；Verify: 假 `curl` 测试含通过、缺头、`:443`、预检模式）

## 5. 切换与手册

- [x] 5.1 编写切换、回退与改 DNS 脚本（Req: 切换可验证可回退；Verify: 脚本测试含切回、调用顺序和 `associate-alias` 备用路径）
- [x] 5.2 编写旧资源删除前检查与删除脚本（Req: 删除旧资源前检查；Verify: 脚本测试含 DNS 仍指向旧分发、清单不含证书）
- [x] 5.3 编写 `infra/README.md`：两份权限策略与控制台步骤、上线清单、踩坑检查项、回滚、密钥更换、费用、拆除顺序（Req: 切换可验证可回退、本机部署身份不能提权；Verify: 测试断言手册里两份策略与 `infra/iam/` 一致（建文件时与 design D16 比对一次）、各不超过 6144 字符、边界不含 IAM 写动作，手册引用的脚本存在且可执行，`make check` 通过）

## Workflow follow-up

- 按 design.md「上线当天清单」上线，结果记入 verification.md 的 Human Acceptance。
- 首次部署遇到缺权限时补 design D16 与手册；上线时验证不带边界建角色被拒绝。
- 观察 7 天后删除旧资源；根域名 DNS 记录留在栈外。
- 另开 change：共用 ALB、集群、数据库改归 curryxu.com。
