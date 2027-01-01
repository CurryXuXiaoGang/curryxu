# Proposal

## Why
owner 要一个只有自己能进的后台：先看到等着处理的事（博客审核、插件上架与问题），以后看用户和使用概况。现在要分别打开两个站才知道。

## What Changes
- 新页面 curryxu.com/admin：只给过了两步验证的站长，别人看到「页面不存在」。
- 「要我做的」一页：汇总博客和秘书的待处理事项，点过去在原站处理。
- 登录服务向两站取数，约定见 `docs/contracts/owner-console.md`。

## Capabilities

### New Capabilities
- `owner-console`: 站长后台：进入条件、待处理事项、向子站取数

### Modified Capabilities
- `home-page`: `/admin` 直接打开返回 200

## Impact
- 可见性与 URL：新增 /admin，只有站长看得到内容，不收录。
- 安全与隐私：新增只给站长的接口和短令牌；经手标题、笔名，不保存；不改表。
- 性能与可访问性：后台单独打包；320px、键盘可用。
- 运维：子站失败记一行；边缘加页面地址；发布多一个仓库 secret。
- 接口：只新增。其余 Impact 项无。

## Non-goals
概况、用户、一个用户（下一个 change `add-owner-insights`）；在后台里直接审核；英文界面。
