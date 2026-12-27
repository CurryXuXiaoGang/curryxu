# Spec Delta

## ADDED Requirements

### Requirement: 账号页名片
账号页 MUST 在名片里显示头像、昵称、邮箱和「注册于 YYYY-MM-DD」（按 Asia/Shanghai）。头像 MUST 是昵称的第一个可见字符（表情组合算一个，拉丁字母大写），没有昵称时取邮箱首字母并显示「还没有昵称」。MUST NOT 提供头像上传。

#### Scenario: 中文昵称
- **GIVEN** 昵称「小明」，注册时间 2026-12-25T17:00:00Z
- **WHEN** 打开 /account
- **THEN** 头像为「小」，显示「注册于 2026-12-26」

#### Scenario: 表情开头
- **GIVEN** 昵称以一个由多个码点组成的家庭表情开头
- **WHEN** 打开 /account
- **THEN** 头像是完整的这一个表情

#### Scenario: 没有昵称
- **GIVEN** 账号 alice@example.com 没有昵称
- **WHEN** 打开 /account
- **THEN** 头像为「A」，显示「还没有昵称」和按钮「设置昵称」，邮箱只出现一次

### Requirement: 账号页修改昵称
名片里 MUST 能就地修改昵称：预填当前值，按 1 到 20 个字符、不含换行校验，不合格不发请求；有「保存」「取消」。保存成功后名片立即更新并提示「昵称已保存」；失败时 MUST 在按钮旁说明原因、保留输入、可重试。

#### Scenario: 保存成功
- **GIVEN** 正在编辑昵称
- **WHEN** 改为「阿明」并保存
- **THEN** 名片和头像变为「阿明」「阿」，页面请求一次续期，焦点回到「修改昵称」

#### Scenario: 不合格或取消
- **GIVEN** 正在编辑昵称
- **WHEN** 清空后保存，再按 Esc
- **THEN** 先在输入框旁显示「请输入昵称」且没有请求；后退出编辑，原昵称不变

#### Scenario: 保存失败
- **GIVEN** 改昵称接口返回 500
- **WHEN** 点击「保存」
- **THEN** 出现「保存失败，请稍后重试」，输入框保留新内容，名片仍是旧昵称

#### Scenario: 会话已失效
- **GIVEN** 改昵称接口返回 401
- **WHEN** 点击「保存」
- **THEN** 跳到登录页，next 为账号页

### Requirement: 账号页的站点入口
账号页 MUST 提供「我的秘书」和「博客」两个整块可点的入口，各带一句说明，在当前标签页打开对应站点。

#### Scenario: 去两个站
- **GIVEN** 用户位于 /account
- **WHEN** 分别点击两个入口
- **THEN** 分别到达 https://mysecretary.curryxu.com/ 和 https://blog.curryxu.com/

#### Scenario: 只用键盘
- **WHEN** 用 Tab 走到入口后按回车
- **THEN** 入口有 2px 实线焦点环，回车到达对应站点

### Requirement: 账号页的登录和安全
「登录和安全」MUST 显示「上次修改：YYYY-MM-DD」（从未改过显示「注册后还没改过」）、「修改密码」链接和两步验证面板。账号页其他部分不得改变两步验证的既定行为。

#### Scenario: 改过与没改过
- **GIVEN** 两个账号，一个改过密码，一个没有
- **WHEN** 分别打开 /account
- **THEN** 分别显示改密日期和「注册后还没改过」

#### Scenario: 恢复码未确认时
- **GIVEN** 两步验证正在显示恢复码且未确认保存
- **WHEN** 查看页面其他操作
- **THEN** 「退出登录」「注销账号」「修改密码」不可用
- **AND** 「我的秘书」「博客」「用户协议」「隐私政策」「去确认」保留 `href`、标为 `aria-disabled`、看上去不可点，点击和回车都不跳转
- **AND** 改昵称的入口和已展开的「保存」不可用，「取消」可用
- **AND** 恢复码步骤提示「点「我已保存」之后才能用这一页的其他功能」
- **AND** 页眉页脚链接不受影响

#### Scenario: 确认保存后恢复
- **GIVEN** 恢复码未确认时上述操作停用
- **WHEN** 用户点「我已保存」
- **THEN** 上述链接和操作全部恢复可用

### Requirement: 账号页的协议状态
「协议和数据」MUST 显示已同意的协议版本和同意日期，并提供「用户协议」「隐私政策」两个链接。账号未同意当前版本时，页面顶部 MUST 提示并提供「去确认」，此时 MUST NOT 提供改昵称。

#### Scenario: 已同意当前版本
- **WHEN** 打开 /account
- **THEN** 显示「已同意 <版本> 版」和同意日期；两个链接分别到 /legal/terms 与 /legal/privacy

#### Scenario: 需要重新确认
- **GIVEN** 会话状态为 `terms_required`
- **WHEN** 打开 /account
- **THEN** 顶部出现「协议有更新」和「去确认」（到 /login，确认后回账号页），改昵称按钮不出现，注销和退出可用

### Requirement: 账号页缺少数据时的显示
认证服务没有返回某项账号资料时，账号页 MUST 不显示依赖它的内容和操作，其余部分照常可用。

#### Scenario: 旧版认证服务
- **GIVEN** 会话接口只返回编号、邮箱、昵称
- **WHEN** 打开 /account
- **THEN** 没有注册日期、改密日期、协议版本文字、改昵称和两步验证；名片、两个站、修改密码、协议链接、退出和注销可用，没有报错

#### Scenario: 读取超过 1 秒
- **GIVEN** 会话接口 3 秒后返回
- **WHEN** 打开 /account
- **THEN** 1 秒后出现骨架屏和读屏可读的「正在检查登录状态」，返回前没有任何账号资料

### Requirement: 账号页布局与可访问性
账号页在宽度 ≥ 768px 时 MUST 左侧名片、右侧内容，以下单列。新增内容 MUST 有中英文，浅色与深色下文字对比度 ≥ 4.5:1，320px 宽无横向滚动条，保存结果与错误能被读屏读到。

#### Scenario: 电脑与手机
- **WHEN** 分别以 1280px 和 390px 宽打开 /account
- **THEN** 前者名片在左、内容在右；后者自上而下单列

#### Scenario: 小屏与无障碍
- **GIVEN** 320px 宽、浅色与深色、中文与英文、邮箱长 60 个字符
- **WHEN** 对默认、编辑昵称、两步验证已开启、注销确认四种状态做自动化无障碍检查
- **THEN** 0 项 serious 或 critical，没有横向滚动条

## MODIFIED Requirements

### Requirement: 账号页与退出
/account MUST 只给登录用户（含需要重新确认协议的）展示账号内容，含指向 /forgot-password 的链接「修改密码」、「退出登录」和「注销账号」；未登录 MUST 跳到登录页且不显示任何账号信息。退出成功后 MUST 回主页；退出失败时 MUST 在按钮旁提示「退出失败，请稍后重试」。

#### Scenario: 未登录访问账号页
- **GIVEN** 访客没有任何会话
- **WHEN** 访客打开 /account
- **THEN** 到达 /login?next=https%3A%2F%2Fcurryxu.com%2Faccount，页面中没有邮箱、昵称和「注销账号」

#### Scenario: 从账号页修改密码
- **GIVEN** 用户已登录，位于 /account
- **WHEN** 用户点击「修改密码」
- **THEN** 到达 /forgot-password 并显示重置密码表单

#### Scenario: 退出登录
- **GIVEN** 用户已登录，位于 /account
- **WHEN** 用户点击「退出登录」
- **THEN** 到达主页；再打开 /account 会跳到登录页

#### Scenario: 状态查询失败
- **GIVEN** 登录状态接口返回 500
- **WHEN** 用户打开 /account
- **THEN** 页面显示「服务暂时不可用，请稍后重试」和「重试」，地址仍为 /account
