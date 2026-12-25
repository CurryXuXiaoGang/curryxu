import { Inject, Injectable } from '@nestjs/common'
import { CLOCK, type Clock } from '../clock'
import { EmailQuotaRepository } from '../codes/email-quota.repository'
import { VerificationCodeService } from '../codes/verification-code.service'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import type { VerificationPurpose } from '../entities/verification-code.entity'
import { apiError } from '../http/api-exception.filter'
import { KeyedQueue } from '../keyed-queue'
import { LEGAL_VERSION } from '../legal/legal.service'
import { SessionService, type SessionTokens } from '../sessions/session.service'
import type { LoginDto, RegisterDto } from './dto'
import { normalizeEmail } from './email.util'
import { assertValidPassword } from './password-rules'
import { burnPasswordCheck, hashPassword, verifyPassword } from './password.util'
import { parseProfileName } from './profile-name'
import { UserRepository } from './user.repository'

const QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000
const LOCK_MS = 15 * 60 * 1000

type LoginResult = { tokens: SessionTokens; termsCurrent: boolean }

@Injectable()
export class AuthService {
  private readonly logins = new KeyedQueue()

  constructor(
    private readonly users: UserRepository,
    private readonly codes: VerificationCodeService,
    private readonly quota: EmailQuotaRepository,
    private readonly sessions: SessionService,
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
      await this.quota.release(reservation)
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

    const tokens = await this.sessions.create(user)
    // 只有账号在这一瞬间被改密或封禁才会到这里
    if (!tokens) throw apiError(401, 'auth.loginFailed')
    return tokens
  }

  login(dto: LoginDto): Promise<LoginResult> {
    const email = this.tryNormalizeEmail(dto.email)
    if (!email) return this.loginNow(null, dto.password)
    // 锁定状态要在耗时的密码核对之前读，同一邮箱不排队，并发请求就全都能试密码
    return this.logins.run(email, () => this.loginNow(email, dto.password))
  }

  private async loginNow(email: string | null, password: string): Promise<LoginResult> {
    const user = email ? await this.users.findByEmail(email) : null
    const now = this.clock.now().getTime()

    // 封禁账号不提示锁定：它和账号不存在、密码错误必须是同一个 401
    if (user?.status === 1 && user.lockedUntil && user.lockedUntil.getTime() > now) {
      const seconds = Math.ceil((user.lockedUntil.getTime() - now) / 1000)
      throw apiError(429, 'auth.locked', { minutes: Math.ceil(seconds / 60) }, seconds)
    }

    if (!user || user.status !== 1) {
      await burnPasswordCheck(password)
      throw apiError(401, 'auth.loginFailed')
    }

    if (!(await verifyPassword(password, user.passwordHash))) {
      await this.users.recordLoginFailure(user.id, new Date(now + LOCK_MS), new Date(now))
      throw apiError(401, 'auth.loginFailed')
    }

    if (user.failedLoginCount > 0 || user.lockedUntil) {
      await this.users.clearLoginFailures(user.id, this.clock.now())
    }
    const tokens = await this.sessions.create(user)
    if (!tokens) throw apiError(401, 'auth.loginFailed')
    return { tokens, termsCurrent: user.termsVersion === LEGAL_VERSION }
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
