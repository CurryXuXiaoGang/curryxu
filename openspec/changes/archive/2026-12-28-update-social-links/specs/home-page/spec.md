# Spec Delta

## ADDED Requirements

### Requirement: 线上的自媒体账号
线上发布的主页 MUST 在自媒体入口列出抖音、小红书、Facebook、Instagram、Telegram、X、YouTube、微信公众号这 8 个平台，链接逐字等于 owner 给出的地址；MUST NOT 列出 Reddit；公众号名字为「小刚AI搭子」，二维码 MUST 指向该公众号。

#### Scenario: 八个平台与各自的地址
- **GIVEN** 主页按线上发布用的配置构建
- **WHEN** 访客打开 /
- **THEN** 自媒体入口依次为抖音、小红书、Facebook、Instagram、Telegram、X、YouTube、微信公众号，没有 Reddit
- **AND** 公众号方格上有「小刚AI搭子」
- **AND** 抖音指向 https://www.douyin.com/user/MS4wLjABAAAAtZkLGJqBIAvTzsKUoFxxIDqleDRl93eauRTDgx61ihJnneVJM3TVSZ1qENP-dxQQ
- **AND** 小红书指向 https://www.rednote.com/user/profile/69168574000000003202bcc3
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

### Requirement: 弹窗里的公众号名字不断行
公众号弹窗的说明里，名字连同两侧引号 MUST 排在同一行，中英文界面都是如此。只有整行宽度放不下它时才 MAY 换行；任何情况下弹窗 MUST NOT 横向溢出。

#### Scenario: 窄屏中英文都不断开
- **GIVEN** 公众号名字为「小刚AI搭子」，浏览器根字号 16px，视口宽分别为 320px 与 375px
- **WHEN** 访客分别在中文和英文界面打开公众号弹窗
- **THEN** 名字和两侧引号在同一行，弹窗没有横向滚动

#### Scenario: 字号放大到放不下
- **GIVEN** 视口宽 320px，浏览器根字号 32px
- **WHEN** 访客打开公众号弹窗
- **THEN** 弹窗没有横向滚动，名字的全部文字可见

### Requirement: 自媒体图标按需加载
自媒体入口顶边在屏幕底边以下超过 200px 时，主页 MUST NOT 请求任何平台图标；进入这个距离后 MUST 取得全部已显示平台的图标。图标取到后，移进视口的方格 MUST NOT 缺图标。

#### Scenario: 离得远时不请求
- **GIVEN** 视口 375×400，自媒体入口顶边在屏幕底边以下超过 200px
- **WHEN** 访客打开 / 且不滚动
- **THEN** 浏览器的网络请求里没有任何平台图标

#### Scenario: 滚近后移动中的方格都有图标
- **GIVEN** 同上，页面已打开
- **WHEN** 访客滚到这一排，这一排继续向左移动半圈
- **THEN** 所有方格（含为循环而重复的）的图标都已画出，移进视口的方格没有空着的图标位

#### Scenario: 图标取不到
- **GIVEN** 平台图标的请求全部失败
- **WHEN** 访客滚到这一排
- **THEN** 每个方格仍显示平台名、仍能打开，页面上没有错误提示

## MODIFIED Requirements

### Requirement: 关于我
「关于我」MUST 依次展示经历、项目经历、技能、教育、认证，内容取自 owner 确认过的中英文文案。

#### Scenario: 中文内容
- **GIVEN** 界面语言为中文
- **WHEN** 访客打开 /
- **THEN** 有「经历」两段、「项目经历」5 项、「技能」6 类、「教育」和「认证」清单

#### Scenario: 英文内容与中文对应
- **GIVEN** 界面语言为英文
- **WHEN** 访客打开 /
- **THEN** 各部分条数与中文相同，页面文字里除语言切换按钮「中文」和公众号名字外没有汉字
