# Spec Delta

## MODIFIED Requirements

### Requirement: 地址可直接打开
/news、/download、/login、/register、/forgot-password、/account、/legal/terms、/legal/privacy、/admin MUST 在直接输入地址或刷新时显示对应页面，响应状态码为 200（/admin 对所有者以外的人显示页面不存在的内容，见 owner-console）；其他不存在的页面地址 MUST 返回状态码 404，按浏览器首选语言说明页面不存在并给出回主页的链接。

#### Scenario: 直接打开和刷新登录页
- **GIVEN** 浏览器没有打开过本站
- **WHEN** 访客直接访问 /login，再按刷新
- **THEN** 两次响应状态码都是 200，页面标题都是「登录」

#### Scenario: 直接打开下载页
- **GIVEN** 浏览器没有打开过本站
- **WHEN** 访客直接访问 /download，再按刷新
- **THEN** 两次响应状态码都是 200，页面标题是「我的秘书」

#### Scenario: 不存在的地址
- **GIVEN** 浏览器首选语言为 zh-CN，没有账号语言和这次访问的选择
- **WHEN** 访客访问 /no-such-page
- **THEN** 响应状态码为 404，页面显示「页面不存在」和指向 / 的链接

#### Scenario: 直接打开某一期早报
- **GIVEN** 浏览器没有打开过本站，已发布 2026-12-27
- **WHEN** 访客直接访问 /news?date=2026-12-27，再按刷新
- **THEN** 两次响应状态码都是 200，页面显示该日早报

#### Scenario: 直接打开后台地址
- **GIVEN** 浏览器没有打开过本站，没有登录
- **WHEN** 访客直接访问 /admin
- **THEN** 响应状态码是 200，页面只显示「页面不存在」和指向 / 的链接
