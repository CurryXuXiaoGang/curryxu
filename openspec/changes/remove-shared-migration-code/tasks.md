# Tasks

## 1. shared.sh 日常化

- [x] 1.1 只保留 `apply`、`compare`、`lock`，删迁移阶段、退回、前提检查（Req: 共用资源防误改；Verify: `bash infra/tests/run.sh shared`）
- [x] 1.2 按线上参数名决定沿用、默认、报错（Req: 共用部署可以增加参数；Verify: 同上）
- [x] 1.3 删 6 个迁移模板并整理模板测试（Req: 共用资源防误改；Verify: Python 测试与 cfn-lint）

## 2. 旧网站脚本

- [x] 2.1 删 `cutover.sh`、`cleanup-old.sh` 和 `lib/cf.sh` 里旧分发部分（Req: 根域名记录只在安全时写入；Verify: `bash infra/tests/run.sh`）
- [x] 2.2 `dns.sh` 改为无记录时新建、指向别处时拒绝（Req: 根域名记录只在安全时写入；Verify: `bash infra/tests/run.sh dns`）
- [x] 2.3 改手册「上线」「拆除顺序」里用到这些脚本的地方（Req: 根域名记录只在安全时写入；Verify: `test_readme.py`）

## 3. 手册与规格收尾

- [x] 3.1 删「切换共用栈」整节和「共用栈」里迁移期内容，改指向它们的链接（Req: 共用资源由本仓库统一管理；Verify: `test_readme.py` 与全文检索）
- [x] 3.2 改 `site-deployment` 的 Purpose（Req: 站点经 HTTPS 在公开域名提供服务；Verify: `openspec validate --all --strict`）
