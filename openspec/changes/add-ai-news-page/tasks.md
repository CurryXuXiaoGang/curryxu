# Tasks

批准：owner 2026-12-27（待办 82，事件 e1752）。

前置：`update-home-profile` 已合入 main 并并入本分支。

## 1. 数据通路与边缘

- [x] 1.1 编写公开数据契约 `docs/contracts/daily-digest.md`，登记 `daily-news` 能力并更新 arch.md §1（Req: 公开版只含给读者看的内容；Verify: 文档含两种文件格式、字段、缓存头与写入顺序）
- [ ] 1.2 增加 `/daily/*` 的文件名放行函数与 `/news` 页面地址（Req: 早报数据不可当网页打开、地址可直接打开；Verify: 边缘测试覆盖放行、404、编码与 `..` 路径）
- [x] 1.3 在边缘栈增加只读源、缓存行为（不缓存）和响应头策略（Req: 公开范围限于公开副本、早报数据不可当网页打开、更新与撤下的生效时间；Verify: 模板测试含 CachingDisabled 与不转发查询串、Cookie、请求头，cfn-lint）
- [x] 1.4 补网页发布与回退只写本站桶的脚本测试（Req: 网页发布不影响早报；Verify: `make infra-check`）

## 2. 阅读最新一期

- [x] 2.1 实现早报读取与格式校验（Req: 加载与读取失败、更新与撤下的生效时间；Verify: Vitest 单元）
- [x] 2.2 用 `marked` 切词实现白名单渲染器（Req: 早报按不可信内容显示；Verify: Vitest 单元覆盖标签、链接协议、图片、表格、生僻写法，样本早报全文不丢字）
- [ ] 2.3 实现 `/news` 页面的四部分、注明与双语界面文字（Req: 早报公开阅读、早报内容与版式、页面语言；Verify: Vitest 组件）
- [ ] 2.4 实现加载占位、失败重试和空列表（Req: 加载与读取失败、缺期与当天未发布；Verify: Vitest 组件）

## 3. 往期与导航

- [ ] 3.1 实现按日期翻看、地址同步和当天未发布提示（Req: 翻看往期、缺期与当天未发布；Verify: Vitest 组件与单元）
- [ ] 3.2 在页眉加入「每日 AI 新闻」并更新 design.md §5（Req: 顶部导航；Verify: 页眉组件测试两种语言与手机菜单）

## 4. 整站检查

- [ ] 4.1 让端到端假站点按新响应头提供早报样例数据（Req: 早报数据不可当网页打开；Verify: 样例请求带 D2 的响应头）
- [ ] 4.2 补 `/news` 端到端与无障碍用例（Req: 早报按不可信内容显示、翻看往期、地址可直接打开；Verify: `make e2e E2E_APP=home`）
- [ ] 4.3 让体积检查覆盖 `/news` 懒加载块（Req: 早报内容与版式；Verify: `make build` 输出两处合计）

## Workflow follow-up

- aidaily 仓库按 `docs/contracts/daily-digest.md` 实现公开发布（另一个仓库，走它的 `AGENTS.md`）。
- owner 部署 `ai-daily-ci` 栈与本站边缘栈，再发布静态页（顺序见 design.md Migration Plan）。
- 上线后人工验收：响应头、读不到原始早报、5 分钟内生效、撤下一期。
