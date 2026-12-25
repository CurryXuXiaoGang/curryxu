import { Inject, Injectable } from '@nestjs/common'
import { CLOCK, type Clock } from '../clock'
import { EmailQuotaRepository } from '../codes/email-quota.repository'
import { VerificationCodeService } from '../codes/verification-code.service'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import type { VerificationPurpose } from '../entities/verification-code.entity'
import { apiError } from '../http/api-exception.filter'
import { normalizeEmail } from './email.util'
import { UserRepository } from './user.repository'

const QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly codes: VerificationCodeService,
    private readonly quota: EmailQuotaRepository,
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
