import { Inject, Injectable } from '@nestjs/common'
import { AccountEventDispatcher } from '../account-events/account-event.dispatcher'
import { CLOCK, type Clock } from '../clock'
import { EmailQuotaRepository } from '../codes/email-quota.repository'
import { VerificationCodeService } from '../codes/verification-code.service'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import type { User } from '../entities/user.entity'
import type { VerificationPurpose } from '../entities/verification-code.entity'
import { apiError } from '../http/api-exception.filter'
import type { Language } from '../i18n/language'
import { KeyedQueue } from '../keyed-queue'
import { LEGAL_VERSION } from '../legal/legal.service'
import { logFailure, logger } from '../logging'
import { SessionService, type SessionTokens } from '../sessions/session.service'
import { TotpService } from '../totp/totp.service'
import { AccessTokenService } from '../tokens/access-token.service'
import { AccountDeletionRepository } from './account-deletion.repository'
import type { LoginDto, RegisterDto, ResetPasswordDto } from './dto'
import { normalizeEmail } from './email.util'
import { assertNotLocked, LOCK_MS } from './lockout'
import { assertValidPassword } from './password-rules'
import { burnPasswordCheck, hashPassword, verifyPassword } from './password.util'
import { parseProfileName } from './profile-name'
import { UserRepository } from './user.repository'

const QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000

type LoginResult = { tokens: SessionTokens; termsCurrent: boolean }

// 旧版 App 没有验证码输入框，把 6 位验证码直接接在密码后面
const APP_SUFFIXED = /^(.*)(\d{6})$/s

// invalid：会话不存在、过期或账号非正常；terms_required：只有网页会得到
type RefreshResult =
  { status: 'invalid' | 'terms_required' } | { status: 'active'; accessToken: string }

type SessionStatus =
  | { status: 'anonymous' }
  | {
      status: 'active' | 'terms_required'
      user: Pick<
        User,
        | 'id'
        | 'email'
        | 'nickname'
        | 'createdAt'
        | 'passwordUpdatedAt'
        | 'termsVersion'
        | 'termsAgreedAt'
        | 'nicknameRev'
        | 'language'
      >
      totpEnabled: boolean
      mfa: boolean
    }

function isRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

@Injectable()
export class AuthService {
  private readonly logins = new KeyedQueue()

  constructor(
    private readonly users: UserRepository,
    private readonly deletions: AccountDeletionRepository,
    private readonly codes: VerificationCodeService,
    private readonly quota: EmailQuotaRepository,
    private readonly sessions: SessionService,
    private readonly accessTokens: AccessTokenService,
    private readonly accountEvents: AccountEventDispatcher,
    private readonly totp: TotpService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async sendCode(
    rawEmail: string,
    purpose: VerificationPurpose,
  ): Promise<{ resendAfterSeconds: number }> {
    const email = normalizeEmail(rawEmail)
    // 额度检查必须在查账号之前：达到上限时，注册与否得到的结果一样
    const now = this.clock.now()
    const reservation = await this.quota.reserve(
      new Date(now.getTime() - QUOTA_WINDOW_MS),
      this.config.emailDailyLimit,
      now,
    )
    if (reservation === null) throw apiError(503, 'auth.mailFailed')

    try {
      return await this.issueCode(email, purpose)
    } catch (error) {
      // 退回额度失败只记日志（多算一次），不能盖掉原本的 503 / 409 / 429
      await this.quota
        .release(reservation)
        .catch((releaseError: unknown) => logFailure('quota_release_failed', releaseError))
      throw error
    }
  }

  async register(dto: RegisterDto): Promise<SessionTokens> {
    // 会拒绝请求的校验都排在 verify 之前，免得输错一项就作废验证码
    const email = normalizeEmail(dto.email)
    assertValidPassword(dto.password)
    const nickname = parseProfileName(dto.nickname)
    if (nickname === null) throw apiError(400, 'user.nameInvalid')
    if (dto.termsVersion !== LEGAL_VERSION) throw apiError(400, 'terms.required')
    await this.codes.verify(email, 'register', dto.code)

    const passwordHash = await hashPassword(dto.password)
    const now = this.clock.now()
    const user = await this.users.insert(
      { email, passwordHash, nickname, termsVersion: LEGAL_VERSION, termsAgreedAt: now },
      now,
    )
    if (!user) throw apiError(409, 'auth.emailTaken')

    const tokens = await this.sessions.create(user, false)
    // 只有账号在这一瞬间被改密或封禁才会到这里
    if (!tokens || tokens === 'code_required') throw apiError(401, 'auth.loginFailed')
    return tokens
  }

  login(dto: LoginDto, app: boolean): Promise<LoginResult> {
    const email = this.tryNormalizeEmail(dto.email)
    if (!email) return this.loginNow(null, dto, app)
    // 锁定状态要在耗时的密码核对之前读，同一邮箱不排队，并发请求就全都能试密码
    return this.logins.run(email, () => this.loginNow(email, dto, app))
  }

  async refresh(token: string | undefined, checkTerms: boolean): Promise<RefreshResult> {
    const found = token ? await this.sessions.find(token) : null
    if (!found) return { status: 'invalid' }
    // 网页没同意新版协议时不续命
    if (checkTerms && found.user.termsVersion !== LEGAL_VERSION) return { status: 'terms_required' }
    const extended = await this.sessions.extend(found.session)
    if (!extended) return { status: 'invalid' }
    const accessToken = await this.sessions.signAccessToken(found.user, extended.mfa)
    return { status: 'active', accessToken }
  }

  async logout(token: string | undefined): Promise<void> {
    if (token) await this.sessions.revoke(token)
  }

  // 返回 false 表示没有有效会话。不看协议版本：没同意新版协议也能注销
  async deleteAccount(token: string | undefined): Promise<boolean> {
    const found = token ? await this.sessions.find(token) : null
    if (!found) return false
    const { id: sessionId, userId } = found.session
    const deleted = await this.deletions.deleteAccount({ userId, sessionId }, this.clock)
    // 事务已提交才触发；不等结果，对方慢或不可用不能拖住注销接口
    if (deleted) this.accountEvents.trigger()
    return deleted
  }

  async sessionStatus(token: string | undefined): Promise<SessionStatus> {
    const found = token ? await this.sessions.find(token) : null
    if (!found) return { status: 'anonymous' }
    const { id, email, nickname, createdAt, passwordUpdatedAt } = found.user
    const { termsVersion, termsAgreedAt, nicknameRev, language } = found.user
    const status = termsVersion === LEGAL_VERSION ? 'active' : 'terms_required'
    return {
      status,
      user: {
        id,
        email,
        nickname,
        createdAt,
        passwordUpdatedAt,
        termsVersion,
        termsAgreedAt,
        nicknameRev,
        language,
      },
      totpEnabled: await this.totp.isEnabled(id),
      mfa: found.session.mfaAt !== null,
    }
  }

  // 不看协议版本：要重新同意协议的也算已登录
  async signedIn(
    token: string | undefined,
  ): Promise<{ signedIn: boolean; language: Language | null }> {
    const found = token ? await this.sessions.find(token) : null
    return { signedIn: found !== null, language: found?.user.language ?? null }
  }

  // 返回 false 表示没有有效会话。先查会话再校验版本：没登录的请求应当得到 401
  async agreeTermsBySession(token: string | undefined, version: unknown): Promise<boolean> {
    const found = token ? await this.sessions.find(token) : null
    if (!found) return false
    if (version !== LEGAL_VERSION) throw apiError(400, 'terms.required')
    return this.users.agreeTerms(found.user.id, LEGAL_VERSION, this.clock.now())
  }

  // 访问令牌在有效期内撤不回，注销和封禁只能靠查账号行发现；同样先认证后校验版本
  async agreeTermsByAccessToken(accessToken: string | undefined, version: unknown): Promise<void> {
    const verified = accessToken ? await this.accessTokens.verify(accessToken) : null
    const user = verified ? await this.users.findById(verified.userId) : null
    if (user?.status !== 1) throw apiError(401, 'auth.tokenInvalid')
    if (version !== LEGAL_VERSION) throw apiError(400, 'terms.required')
    if (!(await this.users.agreeTerms(user.id, LEGAL_VERSION, this.clock.now()))) {
      throw apiError(401, 'auth.tokenInvalid')
    }
  }

  // 返回 null 表示没有有效会话。先查会话再校验协议和昵称；不延长会话
  async changeNicknameBySession(
    token: string | undefined,
    raw: unknown,
  ): Promise<Pick<User, 'nickname' | 'nicknameRev'> | null> {
    const found = token ? await this.sessions.find(token) : null
    if (!found) return null
    if (found.user.termsVersion !== LEGAL_VERSION) throw apiError(403, 'terms.required')
    const nickname = parseProfileName(raw)
    if (nickname === null) throw apiError(400, 'user.nameInvalid')
    const updated = await this.users.updateNickname(found.user.id, nickname, this.clock.now())
    if (updated) logger.log({ event: 'nickname_changed', userId: found.user.id }, 'Account')
    return updated
  }

  // 和改昵称同一套顺序：返回 null 表示没有有效会话；不延长会话
  async changeLanguageBySession(
    token: string | undefined,
    raw: unknown,
  ): Promise<{ language: Language } | null> {
    const found = token ? await this.sessions.find(token) : null
    if (!found) return null
    if (found.user.termsVersion !== LEGAL_VERSION) throw apiError(403, 'terms.required')
    if (raw !== 'zh' && raw !== 'en') throw apiError(400, 'request.invalid')
    if (!(await this.users.updateLanguage(found.user.id, raw, this.clock.now()))) return null
    logger.log({ event: 'language_changed', userId: found.user.id }, 'Account')
    return { language: raw }
  }

  // 给秘书服务器和 App：同样先认证后校验。给了 ifRev 时只在修改次数相等时写入
  async changeNicknameByAccessToken(
    accessToken: string | undefined,
    raw: unknown,
    ifRev: unknown,
  ): Promise<{ applied: boolean; nickname: string | null; nicknameRev: number }> {
    const verified = accessToken ? await this.accessTokens.verify(accessToken) : null
    const user = verified ? await this.users.findById(verified.userId) : null
    if (user?.status !== 1) throw apiError(401, 'auth.tokenInvalid')
    const nickname = parseProfileName(raw)
    if (nickname === null) throw apiError(400, 'user.nameInvalid')
    if (ifRev !== undefined && !isRevision(ifRev)) throw apiError(400, 'request.invalid')

    const updated = await this.users.updateNickname(user.id, nickname, this.clock.now(), ifRev)
    if (updated) {
      logger.log({ event: 'nickname_changed', userId: user.id }, 'Account')
      return { applied: true, ...updated }
    }
    // 没写成：要么 ifRev 对不上，要么认证之后账号被注销或封禁。重读才拿得到并发写入后的值
    const current = await this.users.findById(user.id)
    if (current?.status !== 1) throw apiError(401, 'auth.tokenInvalid')
    return { applied: false, nickname: current.nickname || null, nicknameRev: current.nicknameRev }
  }

  // 和改昵称的同名方法同一套顺序
  async changeLanguageByAccessToken(
    accessToken: string | undefined,
    raw: unknown,
    ifRev: unknown,
  ): Promise<{ applied: boolean; language: Language | null; languageRev: number }> {
    const verified = accessToken ? await this.accessTokens.verify(accessToken) : null
    const user = verified ? await this.users.findById(verified.userId) : null
    if (user?.status !== 1) throw apiError(401, 'auth.tokenInvalid')
    if (raw !== 'zh' && raw !== 'en') throw apiError(400, 'request.invalid')
    if (ifRev !== undefined && !isRevision(ifRev)) throw apiError(400, 'request.invalid')

    const updated = await this.users.updateLanguage(user.id, raw, this.clock.now(), ifRev)
    if (updated) {
      logger.log({ event: 'language_changed', userId: user.id }, 'Account')
      return { applied: true, ...updated }
    }
    // 没写成：要么 ifRev 对不上，要么认证之后账号被注销或封禁。重读才拿得到并发写入后的值
    const current = await this.users.findById(user.id)
    if (current?.status !== 1) throw apiError(401, 'auth.tokenInvalid')
    return { applied: false, language: current.language, languageRev: current.languageRev }
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const email = normalizeEmail(dto.email)
    assertValidPassword(dto.newPassword)
    await this.codes.verify(email, 'reset_password', dto.code)

    const user = await this.users.findByEmail(email)
    if (!user || user.status !== 1) throw apiError(400, 'auth.codeInvalid')

    await this.users.resetPasswordAndRevokeSessions(
      user.id,
      await hashPassword(dto.newPassword),
      this.clock.now(),
    )
  }

  private async loginNow(email: string | null, dto: LoginDto, app: boolean): Promise<LoginResult> {
    const { password } = dto
    const code = dto.code?.trim() || undefined
    // 是否拆分只看请求本身：账号存在与否、开没开启，耗时都一样
    const [, head, suffix] = (app && !code && APP_SUFFIXED.exec(password)) || []
    const user = email ? await this.users.findByEmail(email) : null
    const now = this.clock.now().getTime()

    // 封禁账号不提示锁定：它和账号不存在、密码错误必须是同一个 401
    if (user?.status === 1) assertNotLocked(user, now)

    if (!user || user.status !== 1) {
      await burnPasswordCheck(password)
      if (head !== undefined) await burnPasswordCheck(head)
      throw apiError(401, 'auth.loginFailed')
    }

    const whole = await verifyPassword(password, user.passwordHash)
    const headOnly = head !== undefined && (await verifyPassword(head, user.passwordHash))
    const enabled = (whole || headOnly) && (await this.totp.isEnabled(user.id))
    // 拼接写法只对开启了两步验证的账号有效
    if (!whole && !(headOnly && enabled)) {
      await this.recordFailure(user.id, now)
      throw apiError(401, 'auth.loginFailed')
    }

    if (enabled) await this.checkLoginCode(user.id, whole ? code : suffix, app)

    const tokens = await this.sessions.create(user, enabled)
    // 两步验证在核对密码之后才开启：按缺验证码处理
    if (tokens === 'code_required') throw this.codeMissing(app)
    if (!tokens) throw apiError(401, 'auth.loginFailed')
    // 建成会话才清零：只给对密码不能清掉失败次数
    if (user.failedLoginCount > 0 || user.lockedUntil) {
      await this.users.clearLoginFailures(user.id, this.clock.now())
    }
    return { tokens, termsCurrent: user.termsVersion === LEGAL_VERSION }
  }

  // 没给验证码不算一次失败，也不能清掉已有的失败次数
  private async checkLoginCode(userId: string, code: string | undefined, app: boolean) {
    const extra = { mfaRequired: true } as const
    if (!code) throw this.codeMissing(app)
    const result = await this.totp.verifySecondFactor(userId, code)
    switch (result) {
      case 'ok':
        return
      case 'wrong':
        await this.recordFailure(userId, this.clock.now().getTime())
        throw apiError(401, 'totp.codeRejected', undefined, undefined, extra)
      case 'limited':
        throw await this.totp.tooManyError(userId)
      default:
        result satisfies never
    }
  }

  private codeMissing(app: boolean) {
    const key = app ? 'totp.appSuffix' : 'totp.required'
    return apiError(401, key, undefined, undefined, { mfaRequired: true })
  }

  private recordFailure(userId: string, now: number): Promise<void> {
    return this.users.recordLoginFailure(userId, new Date(now + LOCK_MS), new Date(now))
  }

  private tryNormalizeEmail(raw: string): string | null {
    try {
      return normalizeEmail(raw)
    } catch {
      return null
    }
  }

  private async issueCode(email: string, purpose: VerificationPurpose) {
    const user = await this.users.findByEmail(email)
    if (purpose === 'register') {
      if (user) throw apiError(409, 'auth.emailTaken')
      return this.codes.issue(email, purpose)
    }
    // 邮箱未注册或已封禁时同样走限流并返回成功，只是不发邮件
    return this.codes.issue(email, purpose, { deliver: user?.status === 1 })
  }
}
