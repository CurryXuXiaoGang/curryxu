import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'
import { CLOCK, type Clock } from '../clock'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import { EmailSender } from '../email/email-sender'
import type { VerificationPurpose } from '../entities/verification-code.entity'
import { apiError } from '../http/api-exception.filter'
import { t } from '../i18n/messages'
import { logFailure } from '../logging'
import { EmailQuotaRepository } from './email-quota.repository'
import { VerificationCodeRepository } from './verification-code.repository'

const CODE_TTL_MS = 10 * 60 * 1000
const COOLDOWN_MS = 60 * 1000
const HOUR_MS = 60 * 60 * 1000
const HOURLY_LIMIT = 5
const MAX_ATTEMPTS = 5
const RETENTION_MS = 24 * HOUR_MS

@Injectable()
export class VerificationCodeService {
  // 每个邮箱和用途的最后一个在办请求
  private readonly pending = new Map<string, Promise<unknown>>()

  constructor(
    private readonly codes: VerificationCodeRepository,
    private readonly quota: EmailQuotaRepository,
    private readonly emailSender: EmailSender,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  // deliver=false：走完全相同的冷却 / 次数检查并落库，但不发邮件。用于重置密码时邮箱未注册的情况，
  // 让"请求过于频繁"的响应不泄露该邮箱是否存在。
  issue(
    email: string,
    purpose: VerificationPurpose,
    { deliver = true }: { deliver?: boolean } = {},
  ): Promise<{ resendAfterSeconds: number }> {
    // 冷却和次数是先查后写，并发请求不排队就会一起通过；单任务部署，进程内排队即可
    return this.serialize(`${purpose}:${email}`, () => this.issueNow(email, purpose, deliver))
  }

  // 校验并消耗验证码；任何失败都抛同一条提示，不区分原因
  async verify(email: string, purpose: VerificationPurpose, code: string): Promise<void> {
    const now = this.clock.now()
    const [row] = await this.codes.findRecent(email, purpose, 1)
    if (!row) throw this.invalid()

    // 先原子地占用一次尝试机会，再比对：并发猜测也最多只会比对 MAX_ATTEMPTS 次
    if (!(await this.codes.claimAttempt(row.id, now, MAX_ATTEMPTS))) throw this.invalid()
    if (!this.matches(row.codeHash, this.hash(email, purpose, code))) throw this.invalid()
    if (!(await this.codes.consume(row.id, now))) throw this.invalid()
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeOld(): Promise<void> {
    const before = new Date(this.clock.now().getTime() - RETENTION_MS)
    // 定时任务抛出的错误会被框架连原文一起记下
    try {
      await this.codes.deleteCreatedBefore(before)
      await this.quota.deleteCreatedBefore(before)
    } catch (error) {
      logFailure('purge_failed', error)
    }
  }

  private async issueNow(
    email: string,
    purpose: VerificationPurpose,
    deliver: boolean,
  ): Promise<{ resendAfterSeconds: number }> {
    const now = this.clock.now()
    await this.assertMaySend(email, purpose, now)
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')

    // 先发邮件，成功后再落库：发送失败既不占用冷却和次数，也不会让上一条验证码失效
    if (deliver) await this.deliver(email, purpose, code)

    await this.codes.replace(
      {
        email,
        purpose,
        codeHash: this.hash(email, purpose, code),
        expiresAt: new Date(now.getTime() + CODE_TTL_MS),
      },
      now,
    )
    return { resendAfterSeconds: COOLDOWN_MS / 1000 }
  }

  private async assertMaySend(
    email: string,
    purpose: VerificationPurpose,
    now: Date,
  ): Promise<void> {
    const recent = await this.codes.findRecent(email, purpose, HOURLY_LIMIT)
    const secondsUntil = (from: Date, windowMs: number) =>
      Math.ceil((from.getTime() + windowMs - now.getTime()) / 1000)

    if (recent[0]) {
      const seconds = secondsUntil(recent[0].createdAt, COOLDOWN_MS)
      if (seconds > 0) throw apiError(429, 'auth.codeTooFrequent', { seconds }, seconds)
    }
    const oldest = recent[HOURLY_LIMIT - 1]
    if (oldest) {
      const seconds = secondsUntil(oldest.createdAt, HOUR_MS)
      if (seconds > 0) throw apiError(429, 'auth.codeTooMany', undefined, seconds)
    }
  }

  private async deliver(email: string, purpose: VerificationPurpose, code: string): Promise<void> {
    try {
      await this.emailSender.send({
        to: email,
        subject: t('email.verification.subject'),
        text: t('email.verification.body', { purpose: t(`email.purpose.${purpose}`), code }),
      })
    } catch (error) {
      logFailure('email_send_failed', error)
      throw apiError(503, 'auth.mailFailed')
    }
  }

  private serialize<T>(key: string, task: () => Promise<T>): Promise<T> {
    const result = (this.pending.get(key) ?? Promise.resolve()).then(task)
    const settled = result.then(
      () => undefined,
      () => undefined,
    )
    this.pending.set(key, settled)
    void settled.then(() => {
      if (this.pending.get(key) === settled) this.pending.delete(key)
    })
    return result
  }

  private hash(email: string, purpose: VerificationPurpose, code: string): string {
    return createHmac('sha256', this.config.codeHmacSecret)
      .update(`${email}:${purpose}:${code}`)
      .digest('hex')
  }

  private matches(expectedHex: string, actualHex: string): boolean {
    const a = Buffer.from(expectedHex)
    const b = Buffer.from(actualHex)
    return a.length === b.length && timingSafeEqual(a, b)
  }

  private invalid() {
    return apiError(400, 'auth.codeInvalid')
  }
}
