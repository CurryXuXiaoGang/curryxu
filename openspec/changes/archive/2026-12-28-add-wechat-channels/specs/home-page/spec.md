# Spec Delta

## ADDED Requirements

### Requirement: 线上的自媒体平台
线上发布的主页 MUST 在自媒体入口列出抖音、小红书、Facebook、Instagram、Telegram、X、YouTube、微信视频号、微信公众号这 9 个平台，链接逐字等于 owner 给出的地址；MUST NOT 列出 Reddit；视频号与公众号的名字均为「小刚AI搭子」，二维码 MUST 分别指向 owner 的视频号与公众号。

#### Scenario: 九个平台与各自的地址
- **GIVEN** 主页按线上发布用的配置构建
- **WHEN** 访客打开 /
- **THEN** 自媒体入口依次为抖音、小红书、Facebook、Instagram、Telegram、X、YouTube、微信视频号、微信公众号，没有 Reddit
- **AND** 视频号与公众号方格上各有「小刚AI搭子」
- **AND** 抖音指向 https://www.douyin.com/user/MS4wLjABAAAAtZkLGJqBIAvTzsKUoFxxIDqleDRl93eauRTDgx61ihJnneVJM3TVSZ1qENP-dxQQ
- **AND** 小红书指向 https://www.xiaohongshu.com/user/profile/69168574000000003202bcc3
- **AND** Facebook 指向 https://www.facebook.com/profile.php?id=61597215337189
- **AND** Instagram 指向 https://www.instagram.com/curry.xuxiaogang/
- **AND** Telegram 指向 https://t.me/curryxu
- **AND** X 指向 https://x.com/CurryXuXiaoGang
- **AND** YouTube 指向 https://www.youtube.com/channel/UCSstJCw0XpIyArLLf7IC60w

#### Scenario: 公众号二维码可扫
- **GIVEN** 线上主页，系统外观分别为浅色与深色
- **WHEN** 访客打开公众号弹窗，用另一台手机的微信扫二维码
- **THEN** 弹窗里是一张 720×720、四周带白边的二维码，两种外观下扫出来都进入 owner 的公众号
- **AND** 弹窗写「用微信扫一扫，或在微信里搜「小刚AI搭子」」

#### Scenario: 视频号二维码可扫
- **GIVEN** 线上主页，系统外观分别为浅色与深色
- **WHEN** 访客打开视频号弹窗，用另一台手机的微信扫码
- **THEN** 弹窗里是一张 720×720、四周带白边、只有码没有海报其他内容的图，两种外观下扫出来都进入 owner 的视频号
- **AND** 弹窗写「用微信扫一扫，或在微信里搜「小刚AI搭子」」

## MODIFIED Requirements

### Requirement: 自媒体入口
系统 MUST 按抖音、小红书、Facebook、Instagram、Telegram、X、Reddit、YouTube、微信视频号、微信公众号的顺序显示已配置链接（视频号与公众号为已配置二维码）的平台，每个一个方格，含图标、平台名和已配置的账号名；点击链接平台的方格打开该平台主页。英文界面里抖音、小红书、微信视频号、微信公众号依次显示为 Douyin、rednote、WeChat Channels、WeChat。未配置的 MUST NOT 显示；一个都没有时整段连标题 MUST NOT 显示。

#### Scenario: 只显示配置了的平台
- **GIVEN** 只配置了 YouTube 和抖音的链接
- **WHEN** 访客打开 /
- **THEN** 这一段只有「抖音」「YouTube」两个平台，各自指向配置的链接

#### Scenario: 一个都没配置
- **GIVEN** 没有配置任何链接和二维码
- **WHEN** 访客打开 /
- **THEN** 页面里没有「在这些平台找到我」，也没有暂停按钮

#### Scenario: 英文界面的平台名
- **GIVEN** 配置了小红书链接、视频号二维码和公众号二维码
- **WHEN** 访客把界面语言切为英文
- **THEN** 三个方格的平台名依次为 `rednote`、`WeChat Channels`、`WeChat`
- **AND** 中文界面依次为「小红书」「微信视频号」「微信公众号」

### Requirement: 公众号二维码
点击「微信视频号」或「微信公众号」方格 MUST 打开以该平台名为标题、带该平台二维码和说明的弹窗；配置了名字时说明 MUST 为「用微信扫一扫，或在微信里搜「<名字>」」（英文界面为对应句子），没有名字时 MUST 只写「用微信扫一扫」；弹窗 MUST 能用关闭按钮和 Esc 键关闭，关闭后焦点回到该方格。

#### Scenario: 打开与关闭
- **GIVEN** 配置了公众号二维码
- **WHEN** 访客聚焦「微信公众号」按回车，再按 Esc
- **THEN** 弹窗先出现（二维码带替代文字），后消失，焦点在「微信公众号」上

#### Scenario: 说明里带公众号名字
- **GIVEN** 配置了公众号二维码和名字「示例号」，界面语言为中文
- **WHEN** 访客打开二维码弹窗
- **THEN** 说明为「用微信扫一扫，或在微信里搜「示例号」」

#### Scenario: 没有配置名字
- **GIVEN** 只配置了公众号二维码
- **WHEN** 访客打开二维码弹窗
- **THEN** 说明为「用微信扫一扫」

#### Scenario: 没有二维码
- **GIVEN** 没有配置公众号二维码
- **WHEN** 访客打开 /
- **THEN** 没有「微信公众号」方格

#### Scenario: 视频号的弹窗
- **GIVEN** 视频号与公众号都配置了二维码，界面语言为中文
- **WHEN** 访客聚焦「微信视频号」按回车，再按 Esc
- **THEN** 弹窗标题为「微信视频号」，图片是视频号的码（替代文字「视频号二维码」），关闭后焦点在「微信视频号」方格上

### Requirement: 弹窗里的公众号名字不断行
视频号与公众号弹窗的说明里，名字连同两侧引号 MUST 排在同一行，中英文界面都是如此。只有整行宽度放不下它时才 MAY 换行；任何情况下弹窗 MUST NOT 横向溢出。

#### Scenario: 窄屏中英文都不断开
- **GIVEN** 两个平台的名字都为「小刚AI搭子」，浏览器根字号 16px，视口宽分别为 320px 与 375px
- **WHEN** 访客在中文和英文界面分别打开两个弹窗
- **THEN** 名字和两侧引号在同一行，弹窗没有横向滚动

#### Scenario: 字号放大到放不下
- **GIVEN** 视口宽 320px，浏览器根字号 32px
- **WHEN** 访客打开公众号弹窗或视频号弹窗
- **THEN** 弹窗没有横向滚动，名字的全部文字可见

### Requirement: 关于我
「关于我」MUST 依次展示经历、项目经历、技能、教育、认证，内容取自 owner 确认过的中英文文案。

#### Scenario: 中文内容
- **GIVEN** 界面语言为中文
- **WHEN** 访客打开 /
- **THEN** 有「经历」两段、「项目经历」5 项、「技能」6 类、「教育」和「认证」清单

#### Scenario: 英文内容与中文对应
- **GIVEN** 界面语言为英文
- **WHEN** 访客打开 /
- **THEN** 各部分条数与中文相同，页面文字里除语言切换按钮「中文」和视频号、公众号的名字外没有汉字

## REMOVED Requirements

### Requirement: 线上的自媒体账号
**Reason**: 平台数从 8 变 9，场景名里写着旧的个数，MODIFIED 不允许给场景改名。
**Migration**: 由本次新增的「线上的自媒体平台」取代；原有场景的内容都保留在新需求里。
