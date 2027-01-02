# Spec Delta

## MODIFIED Requirements

### Requirement: 注销账号需二次确认
点击「注销账号」MUST 先显示确认说明：账号三站通用；立即停用；三站个人数据都会清除，含我的秘书的聊天记录、任务和日历，以及博客的点赞、收藏、评论和关注；博客作者的文章和图片也全部删除，想保留要先在博客退出写作；上架到「我的秘书」插件市场的插件也停用，已经装了的人不能再使用；不可逆；充值订单和点数流水匿名保留。「取消」与「确认注销」分开，点确认前 MUST NOT 发出请求，连点只发一次。

#### Scenario: 确认后注销
- **GIVEN** 用户已打开确认说明
- **WHEN** 用户点击「确认注销」且认证服务返回成功
- **THEN** 到达主页并出现「账号已注销。」，浏览器没有会话 Cookie

#### Scenario: 取消
- **GIVEN** 用户已打开确认说明
- **WHEN** 用户点击「取消」
- **THEN** 说明消失，焦点回到「注销账号」，认证服务没有收到注销请求

#### Scenario: 注销失败
- **GIVEN** 认证服务对注销请求返回 500
- **WHEN** 用户点击「确认注销」
- **THEN** 确认说明内出现「注销失败，请稍后重试」，仍为登录状态，可再次点击

#### Scenario: 说明写到博客的内容
- **WHEN** 用户分别以中文和英文打开确认说明
- **THEN** 中文含「以及您在博客的点赞、收藏、评论和关注」和「想保留文章，请先在博客退出写作」，英文含 `your likes, saved posts, comments and follows on the blog` 和 `stop being an author on the blog first`

#### Scenario: 说明写到上架的插件
- **WHEN** 用户分别以中文和英文打开确认说明
- **THEN** 中文在「想保留文章，请先在博客退出写作。」和「此操作不可逆。」之间是「您上架到「我的秘书」插件市场的插件也会停用，已经装了的人不能再使用。」
- **AND** 英文在 `stop being an author on the blog first.` 和 `This cannot be undone.` 之间是 `Plugins you listed in the mysecretary plugin market stop working too, and people who installed them can no longer use them.`

#### Scenario: 手机宽度不溢出
- **GIVEN** 视口宽 320 像素
- **WHEN** 中文或英文打开确认说明
- **THEN** 页面和确认说明都没有横向溢出，「确认注销」和「取消」滚动后可完整看到
