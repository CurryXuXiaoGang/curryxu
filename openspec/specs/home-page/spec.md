# home-page Specification

## Purpose

curryxu.com 的公开主页：任何人不登录就能打开，从这里进入博客、我的秘书和账号页面；同时规定这个站点的地址能直接打开、未知地址如实报告不存在，以及整站跟随系统外观。

## Requirements

### Requirement: 主页不需要登录
打开主页 MUST NOT 要求登录，MUST NOT 向认证接口发出任何请求；主页内容 MUST NOT 因登录状态不同而不同。只有访客进入账号相关页面，或从博客、我的秘书跳过来时，才出现登录页。

#### Scenario: 认证服务不可用时主页照常
- **GIVEN** /api 下的全部接口都返回 500
- **WHEN** 访客打开 /
- **THEN** 四部分内容与页眉导航照常显示，页面上没有错误提示，浏览器没有发出任何 /api 请求

#### Scenario: 已登录时内容相同
- **GIVEN** 用户已登录
- **WHEN** 用户打开 /
- **THEN** 页面主体文字与未登录时逐字相同，没有出现昵称或邮箱

### Requirement: 地址可直接打开
/download、/login、/register、/forgot-password、/account、/legal/terms、/legal/privacy MUST 在直接输入地址或刷新时显示对应页面，响应状态码为 200；其他不存在的页面地址 MUST 返回状态码 404，按浏览器首选语言说明页面不存在并给出回主页的链接。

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

### Requirement: 外观与小屏可访问
主页、下载页与 404 页 MUST 按系统外观偏好显示浅色或深色，不提供手动切换；主页与下载页的底色（含页眉、页脚）浅色为 #FFFFFF、深色为 #0F1011，其上的方格与面板为 #F3F4F5、#232427；两种外观下文字对比度 MUST ≥ 4.5:1，320px 宽视口下 MUST NOT 出现横向滚动条，全部链接与按钮 MUST 能只用键盘操作并显示焦点环。

#### Scenario: 两种外观的检查
- **GIVEN** 系统外观偏好分别为浅色与深色
- **WHEN** 打开 /、/download 和 /no-such-page 并运行自动化无障碍检查
- **THEN** 浅色下 / 和 /download 的底色为 #FFFFFF、/no-such-page 为 #F7F8F8，深色下三页都是 #0F1011，检查报告 0 项 serious 或 critical 违规
- **AND** / 的方格与 /download 的安装步骤面板底色浅色下为 #F3F4F5、深色下为 #232427，圆角 20px
- **AND** 深色下每个平台图标与其方格底色的对比度 ≥ 3:1

#### Scenario: 账号页面底色不变
- **GIVEN** 系统外观偏好为浅色
- **WHEN** 访客依次打开 /、/login
- **THEN** 页面底色依次为 #FFFFFF 与 #F7F8F8

#### Scenario: 小屏与键盘
- **GIVEN** 视口宽 320px，浏览器根字号分别为 16px 与 32px
- **WHEN** 访客打开 / 并用 Tab 依次聚焦
- **THEN** 页面没有横向滚动条，内容不重叠，每个聚焦的控件显示 2px 实线焦点环

### Requirement: 主页内容与个人介绍
系统 MUST 在 https://curryxu.com/ 向任何人按顺序展示个人介绍、自媒体入口、最近的文章、关于我四部分。个人介绍含圆形照片、称呼（唯一的 h1）、职位、简介和两个按钮：「更多介绍」跳到「关于我」，「我的秘书」打开 https://mysecretary.curryxu.com。主页 MUST NOT 出现联系电话、住址或证件号。

#### Scenario: 访客看到个人介绍
- **GIVEN** 访客没有任何会话，界面语言为中文
- **WHEN** 访客打开 /
- **THEN** h1 为「你好，我是 Curry」，其下是「解决方案架构师 · 上海」和简介，照片带替代文字
- **AND** 页面里有「更多介绍」和指向 https://mysecretary.curryxu.com 的「我的秘书」

#### Scenario: 跳到关于我
- **WHEN** 访客点击「更多介绍」，或直接打开 /#about
- **THEN** 「关于我」标题出现在视口内

#### Scenario: 页脚
- **WHEN** 访客滚到页面底部
- **THEN** 页脚有版权、「用户协议」（/legal/terms）、「隐私政策」（/legal/privacy）和「回到顶部」

### Requirement: 工作年限自动计算
简介里的工作年限 MUST 是按访客设备本地日期计算的、自 2011 年 7 月起的整年数。

#### Scenario: 满年当月起加一
- **GIVEN** 设备日期为 2027-07-01
- **WHEN** 访客打开 /
- **THEN** 简介含「超过 16 年」

#### Scenario: 满年前一天
- **GIVEN** 设备日期为 2027-06-30
- **WHEN** 访客打开 /
- **THEN** 简介含「超过 15 年」

### Requirement: 自媒体入口
系统 MUST 按抖音、小红书、Facebook、Instagram、Telegram、X、Reddit、YouTube、微信公众号的顺序显示已配置链接（公众号为已配置二维码）的平台，每个一个方格，含图标、平台名和已配置的账号名；点击方格打开该平台主页。未配置的 MUST NOT 显示；一个都没有时整段连标题 MUST NOT 显示。

#### Scenario: 只显示配置了的平台
- **GIVEN** 只配置了 YouTube 和抖音的链接
- **WHEN** 访客打开 /
- **THEN** 这一段只有「抖音」「YouTube」两个平台，各自指向配置的链接

#### Scenario: 一个都没配置
- **GIVEN** 没有配置任何链接和二维码
- **WHEN** 访客打开 /
- **THEN** 页面里没有「在这些平台找到我」，也没有暂停按钮

### Requirement: 自媒体滚动可停
显示的平台不少于 4 个时，这一排 MUST 自动向左循环移动；点暂停按钮、鼠标悬停或键盘聚焦其中时 MUST 停止，被聚焦的方格 MUST 完整可见。为循环而重复的方格 MUST 对读屏隐藏且不能被键盘聚焦。少于 4 个时 MUST 静止且没有暂停按钮。

#### Scenario: 暂停与继续
- **GIVEN** 配置了 9 个平台，这一排正在移动
- **WHEN** 访客点「暂停」，2 秒后再点「继续」
- **THEN** 暂停期间第一个方格的位置不变，继续后重新向左移动

#### Scenario: 悬停与键盘
- **GIVEN** 配置了 9 个平台
- **WHEN** 访客把鼠标移到这一排上，或用 Tab 依次走过它
- **THEN** 移动停止，Tab 恰好停 9 次，每次聚焦的方格在视口内

#### Scenario: 触屏划动
- **GIVEN** 触屏设备，视口宽 375px，配置了 9 个平台，这一排正在移动
- **WHEN** 访客用手指在这一排上横向划动
- **THEN** 自动移动停止，这一排跟着手指滚动且划动前后不跳位，暂停按钮变为「继续」，页面本身没有横向滚动条
- **AND** 停住后等访客点「继续」才重新移动
- **AND** 在这一排上竖向划动仍滚动页面，点一下方格仍能打开

#### Scenario: 只有两个平台
- **GIVEN** 只配置了 2 个平台
- **WHEN** 访客打开 /
- **THEN** 两个方格静止，各出现一次，没有暂停按钮

### Requirement: 减少动态效果时不滚动
系统设置了减少动态效果时，这一排 MUST NOT 自动移动、MUST 能手动横向滚动看到全部平台，且 MUST NOT 显示重复的方格和暂停按钮。

#### Scenario: 打开前已设置
- **GIVEN** 系统设置为减少动态效果，配置了 9 个平台，视口宽 375px
- **WHEN** 访客打开 /，2 秒后横向滑动这一排
- **THEN** 滑动前方格位置不变，滑到头能看到「微信公众号」，页面本身没有横向滚动条

#### Scenario: 打开后才设置
- **GIVEN** 页面已打开，这一排正在移动
- **WHEN** 系统改为减少动态效果
- **THEN** 不刷新页面移动就停止，暂停按钮消失

### Requirement: 公众号二维码
点击「微信公众号」方格 MUST 打开带说明文字的二维码弹窗；配置了公众号名字时说明 MUST 为「用微信扫一扫，或在微信里搜「<名字>」」（英文界面为对应句子），没有名字时 MUST 只写「用微信扫一扫」；弹窗 MUST 能用关闭按钮和 Esc 键关闭，关闭后焦点回到该方格。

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

### Requirement: 最近的文章占位
「最近的文章」MUST 只显示「文章即将上线」和一句说明，MUST NOT 列出任何文章，MUST NOT 向博客发出请求。

#### Scenario: 空状态
- **GIVEN** 界面语言为中文
- **WHEN** 访客打开 /
- **THEN** 「最近的文章」下显示「文章即将上线」和「第一篇写好后，会出现在这里」

#### Scenario: 博客不可用
- **GIVEN** blog.curryxu.com 无法访问
- **WHEN** 访客打开 /
- **THEN** 这一段显示相同内容，没有错误提示，浏览器没有向博客发出请求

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

### Requirement: 照片不带元数据
线上的照片 MUST 是裁好的正方形图片，体积 ≤ 100 KB，MUST NOT 含 EXIF、XMP、拍摄设备、时间或位置信息。

#### Scenario: 检查发布的照片
- **WHEN** 读取构建产物里的照片文件
- **THEN** 宽高相等、不超过 100 KB，没有 EXIF 与 XMP 数据

#### Scenario: 原图不公开
- **WHEN** 检查构建产物与仓库里受版本控制的文件
- **THEN** 其中没有 1079×1489 的原图

### Requirement: 顶部导航
主页、下载页、账号与协议页面 MUST 使用同一页眉：站名（回主页）、「博客」（https://blog.curryxu.com）、「我的秘书」（https://mysecretary.curryxu.com）、「下载」、「账号」（/account）和语言切换。视口窄于 768px 时，除站名和语言切换外 MUST 收进一个菜单按钮。

#### Scenario: 桌面导航
- **GIVEN** 视口宽 1280px
- **WHEN** 访客打开 / 和 /login
- **THEN** 两页页眉有相同的上述各项

#### Scenario: 手机菜单
- **GIVEN** 视口宽 375px
- **WHEN** 访客用键盘打开菜单，再按 Esc
- **THEN** 菜单里依次有「博客」「我的秘书」「账号」和分组「下载」下的「我的秘书」；Esc 后菜单收起，焦点回到菜单按钮

### Requirement: 语言选择
页眉 MUST 提供中英文切换；切换 MUST 不刷新页面就改变全部界面文字、标签页标题和页面语言声明，并记住在本浏览器。没选过时，首选语言以 zh 开头或取不到时用中文，否则英文。记不住时 MUST 仍能切换且不报错。

#### Scenario: 切换并记住
- **GIVEN** 浏览器首选语言为 en-US，从未选过
- **WHEN** 访客打开 / 看到英文，点「中文」后刷新，再打开 /login
- **THEN** 刷新后与登录页都是中文，页面语言声明为 zh-CN

#### Scenario: 浏览器禁止本地存储
- **GIVEN** 浏览器禁止本地存储
- **WHEN** 访客点语言切换
- **THEN** 当前页面换成另一种语言，没有错误提示

### Requirement: 首页区块标题字号
首页的区块标题「在这些平台找到我」「最近的文章」「关于我」（英文界面为对应标题）MUST 用字重 600，字号在视口宽 768px 及以上为 32px，窄于 768px 为 26px。

#### Scenario: 桌面
- **GIVEN** 浏览器根字号为 16px，视口宽 1280px，配置了至少 1 个自媒体链接
- **WHEN** 访客打开 /
- **THEN** 三个区块标题字号都是 32px，字重 600

#### Scenario: 手机
- **GIVEN** 浏览器根字号为 16px，视口宽 375px，配置了至少 1 个自媒体链接
- **WHEN** 访客打开 /
- **THEN** 三个区块标题字号都是 26px，字重 600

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
