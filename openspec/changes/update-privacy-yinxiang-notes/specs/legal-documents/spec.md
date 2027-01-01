# Spec Delta

## ADDED Requirements

### Requirement: 载明印象笔记插件
两种语言的隐私政策 MUST 载明印象笔记插件（国内版）的运营方、连接后保存什么和何时删除、什么发给印象笔记和 DeepSeek、什么不发送、在哪里处理、不做什么；用户协议 MUST 载明用户同意加密保存所填令牌并按操作发送需要的内容，且使用它须遵守它的服务条款。

#### Scenario: 运营方和发给它什么
- **WHEN** 读取两种语言隐私政策第四条的印象笔记行
- **THEN** 中文含「运营方为北京印象笔记科技有限公司」「app.yinxiang.com」「您的令牌」「笔记（标题和内容）」「搜索的词」「要读的笔记的编号」「您选的笔记本的编号」「从哪一天算起」「不含您在本服务的用户编号、昵称和邮箱」「中国境内」
- **AND** 英文含 `operated by Beijing Yinxiang Biji Technology Co., Ltd.`、`app.yinxiang.com`、`Your token`、`title and content`、`search words`、`the number of the note to read`、`the number of the notebook you chose`、`the date to start from`、`not your user number, nickname, or email`、`Mainland China`

#### Scenario: 发给 DeepSeek 什么
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 8 点和第四条 DeepSeek 行
- **THEN** 第 8 点中文含「查到的笔记的编号、标题、每条内容的前200字和时间（最多10条）」「要读的那一篇的编号、标题和前4000字」「发送给 DeepSeek 用于回复」
- **AND** 英文含 `the note numbers, titles, the first 200 characters of each note, and the times (at most 10 notes)`、`the number, title, and first 4,000 characters`、`sent to DeepSeek`
- **AND** DeepSeek 行中文含「聊天里查到的飞书笔记、有道云笔记和印象笔记」，英文含 `Feishu, Youdao, and Yinxiang Biji notes looked up in chat`

#### Scenario: 令牌怎样保存、何时删除和撤销
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 8 点、保存期限表和安全措施段落
- **THEN** 第 8 点中文含「连得上才加密保存」「同时保存您同意连接的时间」「断开连接、卸载插件或注销账号时，我们删除保存的令牌和您选的笔记本」「不会通知印象笔记作废令牌」「会一次撤销您以前生成的全部令牌」
- **AND** 英文含 `store it in encrypted form only if the connection works`、`store when you agreed to connect`、`we delete the stored token and the notebook you chose`、`do not tell Yinxiang Biji to cancel the token`、`revokes all the tokens you generated before`
- **AND** 令牌行中文含「印象笔记的令牌」「对方不再接受它时也会删除」，英文含 `your Yinxiang Biji token`、`no longer accepts it`
- **AND** 安全措施段落中文含「印象笔记令牌」，英文含 `Yinxiang Biji tokens`

#### Scenario: 不做什么和删不掉什么
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 8 点
- **THEN** 中文含「只支持国内版」「我们不修改、不移动、不删除您的印象笔记」「不读取笔记里的图片和附件」「卸载插件或注销账号都不会删除它」
- **AND** 英文含 `the China edition of Evernote only`、`We do not change, move, or delete your Yinxiang Biji notes`、`do not read images or attachments`、`neither uninstalling the plugin nor deleting your account removes it`

#### Scenario: 在哪里处理和协议里的同意
- **WHEN** 读取两种语言隐私政策的跨境传输段落和用户协议第四条第（五）款、第六条第（三）款
- **THEN** 跨境传输段落中文含「发送给印象笔记，在中国境内处理」，英文含 `sent to Yinxiang Biji and processed in mainland China`
- **AND** 第四条（五）中文含「「有道云笔记」和「印象笔记」也一样」「须遵守它们的服务条款」，英文含 `The same applies to Youdao Note and Yinxiang Biji`、`subject to their terms of service`
- **AND** 第六条（三）中文含「连接有道云笔记、印象笔记」「加密保存您填的密钥或令牌」，英文含 `By connecting Youdao Note or Yinxiang Biji`、`the key or token you enter in encrypted form`

## MODIFIED Requirements

### Requirement: 载明接收方与所在地
两种语言的隐私政策 MUST 用表格列出亚马逊云科技、DeepSeek、飞书、Tavily、支付宝、Apple、GitHub、腾讯（QQ 邮箱）、网易（有道云笔记）、印象笔记、外部服务，每行含处理目的、涉及的数据和所在地；MUST 写明 DeepSeek 在中国境内处理、数据存储在新加坡。

#### Scenario: 接收方表完整
- **WHEN** 读取中文和英文隐私政策的接收方表
- **THEN** 十一个接收方各占一行，每行四个单元格都不为空
- **AND** DeepSeek 行的所在地含「中国境内」或 `mainland China`
- **AND** 腾讯行的所在地含「中国境内」或 `mainland China`
- **AND** 英文飞书行含 `Beijing Feishu Technology Co., Ltd.`

#### Scenario: Tavily 的说明完整
- **WHEN** 读取两种语言的隐私政策
- **THEN** 含 `AlphaAI Technologies Inc.`、`https://tavily.com/privacy`、`support@tavily.com`
- **AND** 中文含「可能保存并用于改进其服务」「保存期限以对方隐私政策为准」「隐私咨询请发邮件到」
- **AND** 英文含 `may retain and use them to improve its services`、`governed by Tavily's privacy policy`、`privacy inquiries`

#### Scenario: 发送内容里的界面语言和构建信息
- **WHEN** 读取中文和英文隐私政策第四条的 DeepSeek 行和 GitHub 行
- **THEN** DeepSeek 行中文含「界面语言」，英文含 `interface language`
- **AND** GitHub 行中文含「程序文件的名称和构建编号」，英文含 `names and build identifiers of the program files`

### Requirement: 载明当前版本的主要变化
两份协议的两种语言 MUST 各有一段本次更新，只说明当前版本相对上一版的主要变化，版本号与正文一致。其他需求 MUST NOT 依赖这一段的字句；每发一版只改这一条需求和这一段。

#### Scenario: 隐私政策的主要变化
- **WHEN** 读取两种语言隐私政策的本次更新
- **THEN** 中文含「本次更新（V3.13）的主要变化」，英文含 `Main changes in this update (V3.13)`
- **AND** 中文含「能连接「印象笔记」（国内版）」「发送给印象笔记的运营方，在中国境内处理」「加密保存您填的令牌，断开连接、卸载插件或注销账号时删除」「这个插件开放之前，不收集也不发送这些信息」
- **AND** 英文含 `able to connect to Yinxiang Biji`、`sent to the operator of Yinxiang Biji and processed in mainland China`、`delete it when you disconnect, uninstall the plugin, or delete your account`、`Until this plugin opens, none of this information is collected or sent`

#### Scenario: 用户协议的主要变化
- **WHEN** 读取两种语言用户协议的本次更新
- **THEN** 中文含「本次更新（V3.13）的主要变化」，英文含 `Main changes in this update (V3.13)`
- **AND** 中文含「插件里加上「印象笔记」」「须遵守它的服务条款」「即同意我们加密保存您填的令牌」
- **AND** 英文含 `Yinxiang Biji is added to the plugins`、`subject to its terms of service`、`by connecting it, you consent that we store the token`

### Requirement: 载明有道云笔记的数据
两种语言的隐私政策 MUST 载明连接有道云笔记时保存什么、保存多久、什么内容发给网易和 DeepSeek，以及删除插件和注销不删什么；用户协议 MUST 载明用户同意加密保存所填密钥并按操作发送需要的内容。

#### Scenario: 有道云笔记存什么和存多久
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 5 点、保存期限表和安全措施段落
- **THEN** 第 5 点中文含「连得上才加密保存」「同时保存您同意连接的时间」「聊天里的笔记卡片可能带有笔记全文」，英文含 `store it in encrypted form only if the connection works`、`store when you agreed to connect`、`may carry the full text of a note`
- **AND** 密钥行中文含「保存到您断开连接、卸载或删除插件，或注销账号」，英文含 `Kept until you disconnect, uninstall or delete the plugin, or delete your account`
- **AND** 安全措施段落中文含「有道云笔记和外部服务的密钥加密保存」，英文含 `the keys for Youdao Note and external services are stored encrypted`

#### Scenario: 有道云笔记发给谁和删不掉什么
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 5 点、网易行、跨境传输段落和用户协议第六条第（三）款
- **THEN** 第 5 点中文含「前200字」「前4000字」「发送给 DeepSeek 用于回复」「注销账号都不会删除它」，英文含 `first 200 characters`、`first 4,000 characters`、`sent to DeepSeek`、`neither uninstalling the plugin nor deleting your account removes it`
- **AND** 网易行中文含「您的密钥」「搜索的词」「中国境内」，英文含 `Your key`、`search words`、`Mainland China`
- **AND** 跨境传输段落中文含「笔记内容和搜索的词会发送给有道」，英文含 `your notes and search words are sent to Youdao`
- **AND** 协议中文含「连接有道云笔记、印象笔记，或者接入、安装外部服务，即同意」，英文含 `By connecting Youdao Note or Yinxiang Biji, or connecting or installing an external service, you consent`
- **AND** 第 5 点中文含「查到的笔记的编号、标题」「要读的那一篇的编号和前4000字」，英文含 `the note numbers, titles`、`the number and the first 4,000 characters`
- **AND** 网易行中文含「运营方为杭州网易竹邮科技有限公司」，英文含 `operated by Hangzhou NetEase Bamboo Mail Technology Co., Ltd.`；协议含「飞书、网易、印象笔记、您接入的外部服务」和 `Feishu, NetEase, Yinxiang Biji, external services you connect`；中文四份不含「网易有道」，英文不含 `NetEase Youdao`

#### Scenario: 选文件夹
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 5 点、保存期限表和网易行
- **THEN** 第 5 点中文含「您可以选笔记记到哪个文件夹」「只保存您选的那个文件夹的编号和名字」「我们会把这一篇挪到您选的文件夹」，英文含 `you can choose which folder your notes go into`、`store only the number and name of the folder you chose`、`we move that note into the folder you chose`
- **AND** 文件夹行中文含「保存到您选回默认、断开连接、卸载插件或注销账号」，英文含 `Kept until you switch back to the default`
- **AND** 网易行中文含「列出文件夹」「您选的文件夹的编号」，英文含 `listing folders`、`the number of the folder you chose`
