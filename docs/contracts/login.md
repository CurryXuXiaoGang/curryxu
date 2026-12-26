# curryxu.com 登录接口约定

2026-12-25 第 3 版。curryxu（登录服务和主页）、mysecretary、blog 三个项目都照这份做。主人审过规划后，由 curryxu 仓库维护；要改先在 curryxu 的 change 里改，再通知另外两边。

## 1. 分工

- 只有登录服务能签发令牌。秘书和博客只拿公钥校验，不查登录库。
- 接口都在 `https://curryxu.com/api/` 下，由 CloudFront 转到共用 ALB 上的登录服务。
- 网页 `/login`、`/register`、`/forgot-password`、`/account`、`/legal/terms`、`/legal/privacy` 都在 `https://curryxu.com`，是静态 React 页面。

## 2. 两种客户端

- **App**：请求带 `X-Client: app`。令牌只走请求体和 JSON 响应，登录服务不读也不发 Cookie。
- **网页**：不带这个头。令牌只走 Cookie，JSON 里没有令牌。

## 3. 接口

| 接口 | 谁用 | 用什么认证 | 请求体 | 成功时返回 |
|---|---|---|---|---|
| `POST /api/auth/email/send-code` | App、curryxu.com | 无 | `email`、`purpose`（`register` 或 `reset_password`） | `resendAfterSeconds` |
| `POST /api/auth/register` | App、curryxu.com | 无 | `email`、`code`、`password`、`nickname`、`termsVersion` | App：`accessToken`、`refreshToken`。网页：`status: active`，发两个 Cookie |
| `POST /api/auth/login` | App、curryxu.com | 无 | `email`、`password` | App：同上。网页：`status` 是 `active`（发两个 Cookie）或 `terms_required`（只发 `cx_refresh`） |
| `POST /api/auth/password/reset` | App、curryxu.com | 无 | `email`、`code`、`newPassword` | `success`。不自动登录，这个账号的所有会话失效 |
| `POST /api/auth/refresh` | App、三个站的网页 | 刷新令牌 | App 传 `refreshToken` | App：`accessToken`、`refreshToken`。网页：`success`，发新的 `cx_access` |
| `POST /api/auth/logout` | App、三个站的网页 | 刷新令牌 | App 传 `refreshToken` | `success`，令牌无效也算成功。网页会清掉两个 Cookie |
| `POST /api/auth/account/delete` | App、curryxu.com、秘书网页 | 刷新令牌 | App 传 `refreshToken` | `success`。网页会清掉两个 Cookie |
| `GET /api/auth/session` | 只给 curryxu.com 的页面 | `cx_refresh` | 无 | `status` 是 `anonymous`、`active` 或 `terms_required`，后两种带 `user`（`id`、`email`、`nickname`）。不延长会话 |
| `POST /api/auth/terms/agree` | 只给 curryxu.com 的页面 | `cx_refresh` | `version` | `success` |
| `GET /api/auth/jwks.json` | 秘书和博客的服务器 | 无 | 无 | 公钥（JWKS） |
| `GET /api/legal/terms`、`/privacy` | 所有人 | 无 | 无 | `version`、`html`、`language` |
| `GET /api/legal/version` | 所有人 | 无 | 无 | `termsVersion`、`privacyVersion` |
| `POST /api/legal/agree` | 只给 App | 访问令牌（Bearer） | `version` | `success` |

成功都是 2xx，客户端不要写死具体数字。

## 4. 访问令牌

- JWT，RS256 签名，头里带 `kid`，有效期 15 分钟。
- 声明：`iss=https://curryxu.com`、`aud=curryxu`、`sub`（用户编号，字符串）、`iat`、`exp`、`nickname`。没有昵称的账号不带 `nickname`。
- 校验方固定只接受 RS256，检查 `iss`、`aud`、`exp`，时间误差最多容许 30 秒。
- 公钥按 `kid` 缓存，遇到没见过的 `kid` 再取一次，并限制频率。换密钥时新旧公钥同时提供，至少 15 分钟。
- 它只用来识别用户，不能用来注销账号。

## 5. 会话（刷新令牌）

- 不透明的随机串，至少 32 字节随机数，数据库只存摘要。
- 有效期 30 天，每次续期重新计算。续期不换令牌，所以多个标签页、多个站同时续期不会出错。
- App 仍要保存每次返回的 `refreshToken`，不要假定它不变。
- 下列情况续期返回 401：过期、已退出、重置过密码、被封禁、已注销；网页还包括没同意新版协议。
- 改密码和封禁最多 15 分钟后在秘书和博客生效。

## 6. Cookie

- `cx_access`：访问令牌。`Domain=curryxu.com; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=900`。
- `cx_refresh`：刷新令牌。不写 `Domain`，`Path=/api/auth; HttpOnly; Secure; SameSite=Strict; Max-Age=34560000`（400 天）。
- `cx_refresh` 只在 curryxu.com 的页面登录或注册时发，续期时不重发；真正的有效期由服务端按 30 天算。原因：Safari 会把其他子域页面请求里发的 Cookie 限制在 7 天。
- 会话失效时两个 Cookie 都清掉；`terms_required` 时保留 `cx_refresh`。

## 7. 来源校验和跨域

- 网页发的写请求必须带 `Origin`，不在名单里返回 403：
  - `refresh`、`logout`：三个站都可以。
  - `account/delete`：只有 `https://curryxu.com` 和 `https://mysecretary.curryxu.com`。
  - 其余：只有 `https://curryxu.com`。
- 跨域（CORS）只对上面前两类接口开放，允许带凭证，返回具体的来源，不用 `*`。允许的请求头只有 `Content-Type`，不放行 `X-Client`。
- App 的请求不读 Cookie，不检查 `Origin`。

## 8. 登录跳转

- 没登录就跳到 `https://curryxu.com/login?next=<完整网址>`。`next` 的协议、域名和端口必须和三个站的地址之一完全一致，不能带用户名；其他一律忽略，登录后回主页。
- 登录页打开时先调 `GET /api/auth/session`（刚重置完密码回到登录页时除外：地址带 `reset=1`，直接显示重置成功的提示和登录表单）：
  - `active`：先续期拿到新的访问令牌，再跳到 `next`，不用输密码。
  - `terms_required`：显示协议确认，同意后续期，再跳到 `next`。
  - `anonymous`：显示登录表单。
- 秘书和博客续期成功、重发后仍是 401 时，要显示错误，不要再跳登录页，否则会来回跳。
- 秘书和博客只在重新登录能解决时返回 401。取不到公钥返回 503，不允许的操作返回 403。

## 9. 用户协议

- 三个站共用一份用户协议和隐私政策，中英文共用一个版本号，文本放在登录服务的代码里，按 `Accept-Language` 返回中文或英文，默认中文。同意记录存在登录库。
- 注册时 `termsVersion` 必填，不是当前版本返回 400。
- 版本更新后：网页在登录页重新确认；App 用自己的重新确认页，走 `/api/legal/version` 和 `/api/legal/agree`，续期不受影响。

## 10. 注销

- 登录服务在一个事务里删掉账号、会话和验证码，并记下要发的通知，然后返回成功。二次确认由调用的页面做。
- 通知：`POST https://mysecretary.curryxu.com/api/internal/account-events`，头是 `Authorization: Bearer <登录服务签名的令牌>`，请求体为空。
- 这个令牌和访问令牌一样用 RS256 签名、头里带 `kid`，公钥在同一个 JWKS。声明：`iss=https://curryxu.com`、`aud=mysecretary-events`、`sub`=用户编号、`jti`=事件编号、`type=account.deleted`，5 分钟过期。
- 不是 2xx 就一直重试，每次重新签名，`jti` 不变；对方要能处理重复通知。
- 通知接口拒绝 `aud=curryxu` 的令牌，普通接口拒绝 `aud=mysecretary-events` 的令牌。
- 博客开始存个人数据时再加进来，`aud=blog-events`，地址是 `https://blog.curryxu.com/api/internal/account-events`。

## 11. 错误、语言和限制

- 错误格式：`{statusCode, message, retryAfterSeconds}`，最后一项只在 429 时有。
- `message` 按 `Accept-Language` 返回中文或英文，默认中文。
- 状态码、提示文案和下面这些规则都和秘书现在的一样：
  - 验证码 6 位，10 分钟有效，最多试 5 次；同一邮箱 60 秒发一次，每小时最多 5 次。
  - 连续输错 5 次密码锁定 15 分钟。
  - 发验证码、注册、登录、重置密码合计每个 IP 每分钟 10 次。
  - 密码 8 到 64 位，要有字母和数字；昵称 1 到 20 个字符；邮箱去首尾空格并转小写。
- 比秘书多两条：
  - 按 IP 限流时返回 429，提示「请求太频繁，请稍后再试」，带 `retryAfterSeconds`。
  - 全站每 24 小时最多发 200 封验证码邮件，数量可以配置。超出时返回 503，提示和发信失败一样；不管邮箱有没有注册，结果都相同。
- CloudFront 不缓存 `/api/*`，并把请求头、Cookie 和查询参数全部转给登录服务。公钥由校验方自己缓存。
- 按 IP 限流时，取 `X-Forwarded-For` 从右往左数第二个地址：最右边是 CloudFront 的，它左边那个是访客的，再往左的可能是伪造的。绕过 CloudFront 直接访问登录服务的请求一律拒绝。

## 12. 数据库

共用的 PostgreSQL 16.16 实例，库名 `curryxu`，应用账号 `curryxu_app`，密钥 `curryxu/db`。库和账号由 mysecretary 仓库的脚本建，库的所有者要设成 `curryxu_app`，表由登录服务自己建。

搬账号的脚本也在 mysecretary 仓库，只写 `users` 这张表，所以它的结构要两边一致：

```sql
CREATE TABLE users (
  id bigint GENERATED BY DEFAULT AS IDENTITY (START WITH 10001) PRIMARY KEY,
  email varchar(254) NOT NULL UNIQUE,
  password_hash varchar(255) NOT NULL,         -- scrypt$N$r$p$salt$hash，和秘书现在的格式一样
  password_updated_at timestamptz,
  nickname varchar(64),
  status smallint NOT NULL DEFAULT 1,          -- 1 正常，3 已封禁；注销时整行删除
  failed_login_count smallint NOT NULL DEFAULT 0,
  locked_until timestamptz,
  terms_version varchar(20),
  terms_agreed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

秘书的老账号保留原编号，都小于 10001；新账号从 10001 开始，不会撞号。

## 13. 上线顺序

1. 登录服务和主页先上线，不影响现在的秘书和博客。
2. 博客单独切换：删掉登录、注册、找回密码、账号和协议页面，也删掉会话 Cookie 和所有调用秘书接口的代码，链接改到 curryxu.com。它现在没有要登录的功能，所以这次不接登录服务。
3. 切换窗口：先确认前两步都已上线并检查过，再搬账号、合并秘书的 PR、装新 App。

## 14. 本机联调

三个项目在本机一起跑时，只改配置里的地址，不另设「开发模式」开关：

- 登录服务配四项：自己的地址、秘书的地址、博客的地址、Cookie 的域。`iss`、来源名单、跨域和注销通知的地址都从前三个地址得出。
- 秘书和博客各配两项：自己的地址（校验 `Origin` 用）、登录服务的地址（默认 `https://curryxu.com`）。`iss`、公钥、登录页和续期的地址都从登录服务的地址得出。
- 主页和登录页在构建时写入同样的三个地址，用来校验 `next`。
- 本机的 Cookie 不写 `Domain`，也不带 `Secure`，其他属性不变。Cookie 不区分端口，所以三个本机地址能共用登录状态；但都要用 `localhost`，不要混用 `127.0.0.1`。
- 线上环境里，三个地址必须是 `https`，Cookie 的域必须是 `curryxu.com`，否则登录服务拒绝启动。

建议的本机地址：

| 项目 | 地址 |
|---|---|
| 主页和登录页 | `http://localhost:5174`，`/api` 转给登录服务（4000 端口） |
| 秘书网页 | `http://localhost:5173`，`/api` 转给秘书后端（3000 端口） |
| 博客 | `http://localhost:3001` |

登录服务「自己的地址」填主页的 `http://localhost:5174`，因为线上接口和页面也是同一个地址。秘书和博客取公钥、续期都会经过主页的开发服务器，所以联调时要先启动主页。
