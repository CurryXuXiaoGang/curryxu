# Spec Delta

## MODIFIED Requirements

### Requirement: 顶部导航
主页、下载页、账号与协议页面 MUST 使用同一页眉：站名（回主页）、「博客」（https://blog.curryxu.com）、「我的秘书」（https://mysecretary.curryxu.com）、「每日 AI 新闻」（/news）、「下载」、账号入口（「登录」或「账号」）和语言切换。视口窄于 768px 时，除站名和语言切换外 MUST 收进一个菜单按钮。

#### Scenario: 桌面导航
- **GIVEN** 视口宽 1280px
- **WHEN** 访客打开 / 和 /login
- **THEN** 两页页眉有相同的上述各项

#### Scenario: 手机菜单
- **GIVEN** 视口宽 375px，访客未登录
- **WHEN** 访客用键盘打开菜单，再按 Esc
- **THEN** 菜单里依次有「博客」「我的秘书」「每日 AI 新闻」「登录」和分组「下载」下的「我的秘书」；Esc 后菜单收起，焦点回到菜单按钮

#### Scenario: 英文导航
- **GIVEN** 访客选了英文，视口宽 1280px
- **WHEN** 访客打开 /
- **THEN** 导航第三项为「Daily AI News」，指向 /news

### Requirement: 地址可直接打开
/news、/download、/login、/register、/forgot-password、/account、/legal/terms、/legal/privacy MUST 在直接输入地址或刷新时显示对应页面，响应状态码为 200；其他不存在的页面地址 MUST 返回状态码 404，按浏览器首选语言说明页面不存在并给出回主页的链接。

#### Scenario: 直接打开和刷新登录页
- **GIVEN** 浏览器没有打开过本站
- **WHEN** 访客直接访问 /login，再按刷新
- **THEN** 两次响应状态码都是 200，页面标题都是「登录」

#### Scenario: 直接打开下载页
- **GIVEN** 浏览器没有打开过本站
- **WHEN** 访客直接访问 /download，再按刷新
- **THEN** 两次响应状态码都是 200，页面标题是「我的秘书」

#### Scenario: 不存在的地址
- **GIVEN** 浏览器首选语言为 zh-CN
- **WHEN** 访客访问 /no-such-page
- **THEN** 响应状态码为 404，页面显示「页面不存在」和指向 / 的链接

#### Scenario: 直接打开某一期早报
- **GIVEN** 浏览器没有打开过本站，已发布 2026-12-27
- **WHEN** 访客直接访问 /news?date=2026-12-27，再按刷新
- **THEN** 两次响应状态码都是 200，页面显示该日早报
