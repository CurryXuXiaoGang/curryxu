# 登录服务（apps/auth）

curryxu.com 的账号与令牌服务（NestJS + TypeORM + PostgreSQL）。接口约定见 [docs/contracts/login.md](../../docs/contracts/login.md)，技术约束见 [docs/baseline/arch.md](../../docs/baseline/arch.md)。

## 命令

以下命令在仓库根目录运行。首次先装依赖：`pnpm --dir apps/auth install`。

| 命令                                                            | 作用                                                                                                             |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `make auth-dev`                                                 | 本机启动：起 compose 的 postgres，库 `curryxu_auth` 不存在则创建，迁移，启动服务（端口 4000）。Ctrl-C 只退出服务 |
| `make auth-migrate`                                             | 编译并执行数据库迁移（`node dist/migrate.js`），连接参数取 `DB_*`                                                |
| `pnpm --dir apps/auth lint`                                     | ESLint 与 Prettier 检查                                                                                          |
| `pnpm --dir apps/auth typecheck`                                | `tsc --noEmit`                                                                                                   |
| `pnpm --dir apps/auth test`                                     | 全部测试；需要 Docker（只跑单测时也会起 `postgres:16.16` 容器）                                                  |
| `pnpm --dir apps/auth exec vitest run test/unit/config.test.ts` | 单个测试文件（路径相对 `apps/auth`）                                                                             |
| `pnpm --dir apps/auth build`                                    | 编译到 `dist/`                                                                                                   |
| `make auth-image-check`                                         | 检查镜像 `curryxu-auth:local`（须先构建）                                                                        |

单独对本机 compose 的 PostgreSQL 跑迁移要带密码：`APP_ENV=local DB_PASSWORD=curryxu make auth-migrate`；改过 `POSTGRES_PORT` 时另带同值的 `DB_PORT`。库 `curryxu_auth` 须已存在（跑过一次 `make auth-dev` 即可）。

`make auth-image-check` 之前先在仓库根目录构建镜像：`docker build -t curryxu-auth:local apps/auth`。它除了查镜像里的文件，还用生产配置（假的数据库地址、现场生成的密钥）启动容器，确认 `/healthz` 返回 200、去掉 `DB_HOST` 时拒绝启动，容器用完即删。

服务端 `keepAliveTimeout` 是 125 秒（`headersTimeout` 126 秒），须大于 ALB 的空闲超时（共用 ALB 为 120 秒）。

部署环境在发布新版本前先跑一次 `node dist/migrate.js`；服务启动时不自动迁移。

## 环境变量

`APP_ENV` 只有写成 `local` 才是本机；未设置或其他值一律按生产处理。只含空白的值视为未设置（`DB_PASSWORD` 除外，原样使用）。启动校验不通过时拒绝启动，日志只指出变量名。

| 变量                       | 默认值                 | 说明                                                                                                                                                                                            |
| -------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_ENV`                  | 按生产处理             | `local` 时放宽检查：允许假发信、`http` 地址、缺省密钥                                                                                                                                           |
| `PORT`                     | `4000`                 | 监听端口                                                                                                                                                                                        |
| `AUTH_SITE_ORIGIN`         | 必填                   | 登录服务自己对外的地址（即主页的地址），也是令牌的 `iss`                                                                                                                                        |
| `AUTH_SECRETARY_ORIGIN`    | 必填                   | 秘书网页的地址                                                                                                                                                                                  |
| `AUTH_BLOG_ORIGIN`         | 必填                   | 博客的地址                                                                                                                                                                                      |
| `AUTH_COOKIE_DOMAIN`       | 空                     | `cx_access` 的 `Domain`；生产必须是 `curryxu.com`                                                                                                                                               |
| `DB_HOST`                  | `localhost`（本机）    | 生产必填。数据库地址                                                                                                                                                                            |
| `DB_PORT`                  | `5432`                 | 数据库端口                                                                                                                                                                                      |
| `DB_NAME`                  | `curryxu_auth`（本机） | 生产必填，值为 `curryxu`                                                                                                                                                                        |
| `DB_USER`                  | `curryxu`（本机）      | 生产必填，值为 `curryxu_app`                                                                                                                                                                    |
| `DB_PASSWORD`              | 空（本机）             | 生产必填。生产环境连库用 TLS，并用镜像内的 RDS 根证书校验                                                                                                                                       |
| `EMAIL_PROVIDER`           | `ses`                  | `ses` 或 `mock`。**本机没有 SES 时必须设 `mock`**（邮件内容打印到日志）；生产拒绝 `mock`                                                                                                        |
| `SES_REGION`               | 无                     | 用 `ses` 时必填（本机也一样）                                                                                                                                                                   |
| `SES_FROM_ADDRESS`         | 无                     | 用 `ses` 时必填                                                                                                                                                                                 |
| `AUTH_EMAIL_DAILY_LIMIT`   | `200`                  | 全站每 24 小时最多受理的验证码邮件数，正整数                                                                                                                                                    |
| `AUTH_SIGNING_PRIVATE_KEY` | 本机启动时临时生成     | RSA（至少 2048 位）私钥 PEM，不加密；生产必填。临时密钥重启即换，访问令牌随之失效                                                                                                               |
| `AUTH_EXTRA_PUBLIC_KEYS`   | 空                     | 零个或多个 `BEGIN PUBLIC KEY` 公钥 PEM，只用于发布和校验（换密钥用）                                                                                                                            |
| `AUTH_CODE_HMAC_SECRET`    | 本机启动时随机生成     | 验证码摘要密钥，至少 32 个字符；生产必填                                                                                                                                                        |
| `AUTH_ORIGIN_SECRETS`      | 空                     | 回源密钥，可配多个，**英文逗号分隔**，每个值去掉首尾空白，忽略空项；**每个值至少 32 个字符**；生产环境一个有效值都没有时拒绝启动。配置后除 `/healthz`、`/readyz` 外的请求须带 `X-Origin-Verify` |
| `AUTH_TOTP_KEY`            | 本机启动时随机生成     | 加密验证器密钥用，64 位十六进制（32 字节）；生产必填。本机不固定它的话，重启后已开启的验证码全部失效（恢复码仍能用）                                                                            |
| `AUTH_OWNER_ACCOUNT_ID`    | 空                     | 站长的账号编号（正整数）。`/api/auth/admin/*` 只给过了两步验证的这个账号，其他人 404；没配时对所有人 404。写错时拒绝启动                                                                        |

生产环境的三个地址必须是 `https`；三个地址都只写协议、域名和端口（不带路径和结尾斜杠）。密钥不进仓库和镜像。

## 两步验证

接口、状态码和试错限制见 [接口约定 3.1](../../docs/contracts/login.md#31-两步验证)：登录接口的可选字段 `code`，以及只给网页会话的 `GET /api/auth/totp`、`POST /api/auth/totp/{setup,enable,disable,recovery-codes}`。代码在 `src/totp/`。

- 加密密钥是上表的 `AUTH_TOTP_KEY`。
- 验证器和恢复码都丢了时用 `infra/totp-reset.sh <邮箱>` 清除，它在 ECS 一次性任务里运行 `dist/totp-reset.js`。用法、密钥的补充和上线步骤见 [infra/README.md「两步验证」](../../infra/README.md#两步验证)。
- 服务的日志事件只带事件名和账号编号（`userId`）：`totp_enabled`、`totp_disabled`、`totp_recovery_codes_regenerated`、`totp_recovery_code_used`、`totp_code_rejected`、`totp_limit_reached`。
- 清除任务的日志：成功是 `totp_cleared`（带 `userId`）；失败是 `totp_reset_failed`（不带 `userId`，只带原因、出错的变量名，或错误类型与调用栈，不记错误文字）。

## 本机联调

`make auth-dev` 的默认配置如下，环境变量可覆盖：

| 项                      | 默认值                                                    |
| ----------------------- | --------------------------------------------------------- |
| `APP_ENV`               | `local`                                                   |
| `PORT`                  | `4000`                                                    |
| `AUTH_SITE_ORIGIN`      | `http://localhost:5174`（主页和登录页，`/api` 转给 4000） |
| `AUTH_SECRETARY_ORIGIN` | `http://localhost:5173`                                   |
| `AUTH_BLOG_ORIGIN`      | `http://localhost:3001`                                   |
| `AUTH_COOKIE_DOMAIN`    | 空（本机 Cookie 不写 `Domain`，也不带 `Secure`）          |
| `EMAIL_PROVIDER`        | `mock`（验证码看服务日志）                                |
| `POSTGRES_PORT`         | `5432`；被占用时用 `POSTGRES_PORT=5433 make auth-dev`     |
| `DB_HOST`               | `localhost`                                               |
| `DB_PORT`               | 同 `POSTGRES_PORT`                                        |
| `DB_NAME`               | `curryxu_auth`                                            |
| `DB_USER`               | `curryxu`                                                 |
| `DB_PASSWORD`           | `curryxu`                                                 |

`auth-dev.sh` 只在 compose 的 PostgreSQL 容器里建库；`DB_HOST`、`DB_PORT` 指向别处时要自己先建好。

启动顺序：**先启动主页**（5174），再启动秘书和博客。秘书和博客取公钥、续期都经过主页的开发服务器（约定 §14）。三个项目都要用 `localhost`，不要混用 `127.0.0.1`。

## 更换签名密钥

分三次部署：

1. 把新公钥加进 `AUTH_EXTRA_PUBLIC_KEYS`，仍用旧私钥签名。
2. `AUTH_SIGNING_PRIVATE_KEY` 换成新私钥，旧公钥挪到 `AUTH_EXTRA_PUBLIC_KEYS`。
3. 至少 15 分钟 30 秒后删掉旧公钥。

私钥泄露时直接换掉、不保留旧公钥：现有访问令牌立刻失效，刷新令牌不受影响。

## 发布新版协议

协议正文在 `src/legal/content/`（中英文各两份，秘书 App 和主页共用），发布日期只由 `src/legal/legal.service.ts` 里的 `LEGAL_VERSION` 决定。改协议**文字**时也必须换版本号，否则已同意旧文案的账号不会被要求重新同意；正文里的版本号（如 `V3.4`）、「主要变化」和版本历史一起改，测试里有对应断言。

`LEGAL_VERSION` 应等于实际发布日期；改好后当天没发出去，合并和部署前改成实际发布日期。

1. 把 `LEGAL_VERSION` 改成发布当天的日期（`YYYY-MM-DD`）。只改日期时，正文不用改，`test/unit/legal-content.test.ts` 里的日期断言要一起改。改日期之前不要合并到 main 或部署。
2. 运行 `pnpm --dir apps/auth test`。
3. 合并到 main，确认 GitHub 上的 `make check` 通过。
4. 部署前确认发布顺序，见 [infra/README.md「发布与回滚」](../../infra/README.md#发布与回滚)。注意：合并之后，从 main 运行任何 `release-auth` 或 `release-all`（即使是为了别的事）都会把新协议发出去。

   部署登录服务：手动触发 GitHub Actions 的 `curryxu-com-release`，动作按该版发布说明选，版本填 main 当前提交号前 8 位，`url` 填 `https://curryxu.com`（域名尚未切换时才填分发的默认域名）。

5. 读线上两种语言的协议和版本号，核对日期与正文。工作流里的线上检查（`smoke`）不核对日期和正文，要单独读。公司网络下的这台电脑访问不了 `*.curryxu.com`：改用手机网络运行下面的命令，或把其中的域名换成分发的默认域名 `*.cloudfront.net`（栈 `curryxu-com-edge` 的输出 `DistributionDomainName`，见 [infra/README.md](../../infra/README.md)）。

   ```sh
   curl -fsS https://curryxu.com/api/legal/version
   for lang in zh en; do
     for type in terms privacy; do
       curl -fsS -H "Accept-Language: $lang" "https://curryxu.com/api/legal/$type"
       echo
     done
   done
   ```

版本更新后，网页要在登录页重新确认才能续期；App 走自己的重新确认页，续期不受影响。

## 数据保留

每天 3 点（容器时间；未设 `TZ` 时为 UTC）清理：创建超过 24 小时的验证码记录和发信额度记录，以及已过期的会话；同时删掉超过 24 小时仍未确认的两步验证密钥。

## 注销通知

账号注销时，登录服务给秘书和博客各记一条事件，再把 `account_events` 表里的待发事件按 `target` 发出：

| `target`      | 地址                                                     | 令牌受众             |
| ------------- | -------------------------------------------------------- | -------------------- |
| `mysecretary` | `AUTH_SECRETARY_ORIGIN` + `/api/internal/account-events` | `mysecretary-events` |
| `blog`        | `AUTH_BLOG_ORIGIN` + `/api/v1/internal/account-events`   | `blog-events`        |

不认识的 `target` 不发送，按失败处理。两条各自发送、各自重试。

- 每 10 秒扫描一次到期事件；服务启动（数据库连上后）和注销成功后立即扫描一次。
- 单次发送超时 5 秒，只有 2xx 算送达，不跟随重定向。
- 送达即删除该事件。失败则过 30 秒再试，间隔逐次翻倍，最长 3000 秒，不放弃。

### 卡住日志

事件创建超过 1 小时后，每次发送失败都向 stdout 写一行 JSON 错误日志，字段如下：

| 字段         | 含义                                                                                                 |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| `level`      | 固定 `error`                                                                                         |
| `timestamp`  | 本次失败的时间（ISO 8601）                                                                           |
| `event`      | 固定 `account_event_stuck`                                                                           |
| `eventId`    | 事件编号                                                                                             |
| `target`     | 事件的接收方                                                                                         |
| `attempts`   | 已失败的次数（含本次）                                                                               |
| `ageSeconds` | 事件创建至今的秒数                                                                                   |
| `httpStatus` | 对方返回非 2xx 时的状态码                                                                            |
| `errorName`  | 没拿到响应时的错误码（如 `ECONNREFUSED`），没有错误码时为错误名（如 `TimeoutError`）；与上一项二选一 |

按日志里的 `eventId` 排查：

```sql
SELECT id, user_id, attempts, next_attempt_at, created_at FROM account_events WHERE id = '事件编号';
```

查不到记录说明事件已经送达。
