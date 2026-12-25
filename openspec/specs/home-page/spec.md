# home-page Specification

## Purpose

curryxu.com 的公开主页：任何人不登录就能打开，从这里进入博客、我的秘书和账号页面；同时规定这个站点的地址能直接打开、未知地址如实报告不存在，以及整站跟随系统外观。

## Requirements

### Requirement: 主页内容与入口
系统 MUST 在 https://curryxu.com/ 向任何人展示站名「curryxu」、指向 https://blog.curryxu.com 的链接「博客」、指向 https://mysecretary.curryxu.com 的链接「我的秘书」和指向 /account 的「账号」入口；主页只有中文，MUST NOT 出现 owner 的个人经历、联系方式等信息。

#### Scenario: 访客看到三个入口
- **GIVEN** 访客没有任何会话
- **WHEN** 访客打开 /
- **THEN** 页面标题（h1）为「curryxu」，有链接「博客」（指向 https://blog.curryxu.com）、「我的秘书」（指向 https://mysecretary.curryxu.com）和「账号」（指向 /account）

#### Scenario: 英文浏览器看到的主页仍是中文
- **GIVEN** 浏览器首选语言为 en-US
- **WHEN** 访客打开 /
- **THEN** 链接文字为「博客」「我的秘书」「账号」

### Requirement: 主页不需要登录
打开主页 MUST NOT 要求登录，MUST NOT 向认证接口发出任何请求；主页内容 MUST NOT 因登录状态不同而不同。只有访客进入账号相关页面，或从博客、我的秘书跳过来时，才出现登录页。

#### Scenario: 认证服务不可用时主页照常
- **GIVEN** /api 下的全部接口都返回 500
- **WHEN** 访客打开 /
- **THEN** 主页的三个入口照常显示，页面上没有错误提示，浏览器没有发出任何 /api 请求

#### Scenario: 已登录时内容相同
- **GIVEN** 用户已登录
- **WHEN** 用户打开 /
- **THEN** 页面主体文字与未登录时逐字相同，没有出现昵称或邮箱

### Requirement: 地址可直接打开
/login、/register、/forgot-password、/account、/legal/terms、/legal/privacy MUST 在直接输入地址或刷新时显示对应页面，响应状态码为 200；其他不存在的页面地址 MUST 返回状态码 404，说明页面不存在并给出回主页的链接。

#### Scenario: 直接打开和刷新登录页
- **GIVEN** 浏览器没有打开过本站
- **WHEN** 访客直接访问 /login，再按刷新
- **THEN** 两次响应状态码都是 200，页面标题都是「登录」

#### Scenario: 不存在的地址
- **GIVEN** 浏览器首选语言为 zh-CN
- **WHEN** 访客访问 /no-such-page
- **THEN** 响应状态码为 404，页面显示「页面不存在」和指向 / 的链接

### Requirement: 外观与小屏可访问
主页与 404 页 MUST 按系统外观偏好显示浅色或深色配色，不提供手动切换；两种外观下文字对比度 MUST ≥ 4.5:1，320px 宽视口下 MUST NOT 出现横向滚动条，全部链接 MUST 能只用键盘到达并显示焦点环。

#### Scenario: 两种外观的检查
- **GIVEN** 系统外观偏好分别为浅色与深色
- **WHEN** 打开 / 和 /no-such-page 并运行自动化无障碍检查
- **THEN** 背景色依次为 #F7F8F8 与 #0F1011，检查报告 0 项 serious 或 critical 违规

#### Scenario: 小屏与键盘
- **GIVEN** 视口宽 320px
- **WHEN** 访客在 / 上用 Tab 依次聚焦
- **THEN** 页面没有横向滚动条，「博客」「我的秘书」「账号」都能获得焦点并显示 2px 实线焦点环
