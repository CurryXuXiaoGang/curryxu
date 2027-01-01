# Spec Delta

## ADDED Requirements

### Requirement: 网站图标
curryxu.com 的每个页面 MUST 在浏览器标签上显示蓝色笔尖图标（包括页面不存在的地址），添加到 iPhone 主屏幕时 MUST 使用同一图案的 180×180 不透明图；直接访问 /favicon.ico MUST 返回含 16、32、48 三个尺寸的该图标。

#### Scenario: 页面声明的图标能取到
- **GIVEN** 浏览器没有打开过本站
- **WHEN** 打开 /
- **THEN** 页面声明的标签图标和主屏幕图标都能作为图片加载，控制台没有内容安全策略拦截

#### Scenario: 固定地址的图标
- **WHEN** 访问 /favicon.ico
- **THEN** 响应状态码为 200，内容是含 16、32、48 三个尺寸的图标，缓存要求每次回源确认

#### Scenario: 不存在的地址与后台地址图标相同
- **GIVEN** 没有登录
- **WHEN** 分别打开 /no-such-page 和 /admin
- **THEN** 两个标签显示同一个笔尖图标

#### Scenario: 换图后拿到新图
- **GIVEN** 浏览器缓存过旧图标，站点换了图后重新发布
- **WHEN** 打开 /
- **THEN** 页面声明的图标地址与换图前不同
