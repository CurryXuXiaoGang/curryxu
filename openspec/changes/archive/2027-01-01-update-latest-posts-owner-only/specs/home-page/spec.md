# Spec Delta

## MODIFIED Requirements

### Requirement: 最近的文章列表
「最近的文章」MUST 向任何访客按博客公开接口返回的顺序，显示要列的那种语言里站长写的前 3 篇文章，每篇一个格子。视口宽 768px 及以上时三列并排，格子宽度 MUST NOT 随篇数改变；窄于 768px 时排成可左右滑动的一行。多于 3 篇时只显示 3 篇。站长写的指作者主页地址为 `curry`；答复里作者为空（博客没打开作者资料）的也算。其他作者的 MUST NOT 出现，含已退出写作、主页地址为空的。

#### Scenario: 三篇
- **GIVEN** 博客返回 3 篇界面语言的文章，视口宽 1280px
- **WHEN** 访客打开 /
- **THEN** 「最近的文章」下有 3 个等宽、等高、并排的格子，顺序与返回一致

#### Scenario: 一篇或两篇
- **GIVEN** 博客返回 1 篇或 2 篇界面语言的文章，视口宽 1280px
- **WHEN** 访客打开 /
- **THEN** 有同样数量的格子，从左排起，每个宽度为内容区的三分之一栏，右侧留空，没有占位格子

#### Scenario: 手机左右滑动
- **GIVEN** 博客返回 3 篇，视口宽 375px
- **WHEN** 访客打开 /，在这一行上向左滑，或用 Tab 依次聚焦
- **THEN** 三个格子依次可见，第二个在滑动前露出一部分，页面本身没有横向滚动条

#### Scenario: 别人的文章不出现
- **GIVEN** 博客打开了作者资料，最近的文章里有站长的 2 篇、别人的和已退出写作的人的若干篇
- **WHEN** 访客打开 /
- **THEN** 只有站长的 2 个格子

#### Scenario: 作者资料关着
- **GIVEN** 博客没打开作者资料：带作者条件的请求一律返回空列表，其他请求返回 3 篇且作者都为空
- **WHEN** 访客打开 /
- **THEN** 列出这 3 篇

### Requirement: 向博客取文章
打开主页时浏览器 MUST 向 https://blog.curryxu.com/api/v1/posts（末尾无斜杠）发 GET：先带 `author=curry`，按 `language=<界面语言>&page_size=3` 取，为空再取另一种语言（这次打开里已取到过站长署名文章的直接用）；两种都没有时 MUST 不带 `author` 照此再取一遍。此外不请求。请求 MUST NOT 带 Cookie 或自定义请求头，结果 MUST NOT 写入浏览器存储。格子链接 MUST 只指向 https://blog.curryxu.com/ 下的地址。

#### Scenario: 请求的样子
- **GIVEN** 浏览器里有登录用的 Cookie，界面语言为中文，博客打开了作者资料且站长有中文文章
- **WHEN** 访客打开 /
- **THEN** 发往博客的请求只有 `GET /api/v1/posts?author=curry&language=zh&page_size=3` 这一条，没有 Cookie 头，没有 OPTIONS 预检，页面的内容安全策略没有拦截它

#### Scenario: 本语言为空时再请求一次
- **GIVEN** 界面语言为英文，这次打开还没取到过中文文章，博客打开了作者资料，站长只有中文文章
- **WHEN** 访客打开 /
- **THEN** 依次发出带 `author=curry` 的 `language=en` 与 `language=zh` 两条请求，之后没有第三条

#### Scenario: 另一种语言已经取到过
- **GIVEN** 博客打开了作者资料，站长只有中文文章，中文界面已列出
- **WHEN** 访客点「English」，之后再点「中文」
- **THEN** 发往博客的请求一共只有带 `author=curry` 的 `language=zh`、`language=en` 两条，英文界面列出那些中文文章并注明 `Written in Chinese`

#### Scenario: 切换语言
- **GIVEN** 主页已显示中文文章，这次打开还没看过英文，博客打开了作者资料且站长两种语言都有文章
- **WHEN** 访客点「English」，英文列表出现后点「中文」
- **THEN** 点「English」时多发一条带 `author=curry` 的 `language=en` 请求，点「中文」时没有新的请求

#### Scenario: 指向别处的地址
- **GIVEN** 返回的某篇中文或英文文章地址不在 https://blog.curryxu.com/ 下
- **WHEN** 访客打开 /
- **THEN** 按取不到文章处理，页面上没有指向该地址的链接

#### Scenario: 站长没有可列的文章
- **GIVEN** 界面语言为中文，带 `author=curry` 的两种语言都返回空列表
- **WHEN** 访客打开 /
- **THEN** 再发不带 `author` 的请求：`language=zh`，为空再 `language=en`

#### Scenario: 作者资料关着时切换语言
- **GIVEN** 博客没打开作者资料、两种语言都有文章，中文界面已列出
- **WHEN** 访客点「English」
- **THEN** 列出英文文章，而不是手里的中文文章
