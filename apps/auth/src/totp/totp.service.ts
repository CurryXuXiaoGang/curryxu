import { type HttpException, Inject, Injectable } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'
import { assertNotLocked, LOCK_MS } from '../auth/lockout'
import { verifyPassword } from '../auth/password.util'
import { UserRepository } from '../auth/user.repository'
import { CLOCK, type Clock } from '../clock'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import type { User } from '../entities/user.entity'
import { apiError } from '../http/api-exception.filter'
import { KeyedQueue } from '../keyed-queue'
import { logFailure, logger } from '../logging'
import { hashRecoveryCode, newRecoveryCodes } from './recovery-codes'
import { openSecret, sealSecret } from './secret-box'
import { TotpRepository, type TotpSession } from './totp.repository'
import { base32Encode, generateSecret, matchStep, otpauthUri } from './totp.util'

const PENDING_MS = 10 * 60 * 1000
// 从失效时间起算，加上 10 分钟有效期正好是取得密钥后 24 小时
const PENDING_RETENTION_MS = 24 * 60 * 60 * 1000 - PENDING_MS
const FAILURE_WINDOW_MS = 24 * 60 * 60 * 1000
const FAILURE_LIMIT = 10
const TOTP_CODE = /^\d{6}$/

export type SecondFactorResult = 'ok' | 'wrong' | 'limited'

type TotpEvent =
  | 'totp_enabled'
  | 'totp_disabled'
  | 'totp_recovery_codes_regenerated'
  | 'totp_recovery_code_used'
  | 'totp_code_rejected'
  | 'totp_limit_reached'

const stripSpaces = (code: string) => code.replace(/\s/g, '')

@Injectable()
export class TotpService {
  // 锁定状态要在耗时的密码核对之前读，同一账号不排队，并发请求就全都能试
  private readonly attempts = new KeyedQueue()

  constructor(
    private readonly totp: TotpRepository,
    private readonly users: UserRepository,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async isEnabled(userId: string): Promise<boolean> {
    return !!(await this.totp.find(userId))?.enabledAt
  }

  async status(userId: string): Promise<{ enabled: boolean; recoveryCodesLeft: number }> {
    return {
      enabled: await this.isEnabled(userId),
      recoveryCodesLeft: await this.totp.countUnusedRecoveryCodes(userId),
    }
  }

  async retryAfterSeconds(userId: string): Promise<number> {
    const startedAt = (await this.totp.find(userId))?.failedWindowStartedAt
    if (!startedAt) return 0
    const left = startedAt.getTime() + FAILURE_WINDOW_MS - this.clock.now().getTime()
    return Math.max(0, Math.ceil(left / 1000))
  }

  // 6 位数字按验证码，其他按恢复码；恢复码通过即作废。totpOnly：恢复码一律不认也不消耗
  async verifySecondFactor(
    userId: string,
    code: string,
    { totpOnly = false } = {},
  ): Promise<SecondFactorResult> {
    const row = await this.totp.find(userId)
    if (!row?.enabledAt) return 'wrong'
    const input = stripSpaces(code)
    return this.limited(userId, async () => {
      if (TOTP_CODE.test(input)) {
        const step = this.matchingStep(userId, row.secretCiphertext, input)
        return step !== null && this.totp.claimStep(userId, step, this.clock.now())
      }
      if (totpOnly) return false
      const used = await this.totp.consumeRecoveryCode(
        userId,
        hashRecoveryCode(input),
        this.clock.now(),
      )
      if (used) this.log('totp_recovery_code_used', userId)
      return used
    })
  }

  async tooManyError(userId: string): Promise<HttpException> {
    return apiError(429, 'totp.tooMany', undefined, await this.retryAfterSeconds(userId))
  }

  setup(session: TotpSession, password: string): Promise<{ secret: string; otpauthUri: string }> {
    const { userId } = session
    return this.attempts.run(userId, async () => {
      const user = await this.unlockedUser(userId)
      await this.checkPassword(user, password)
      const secret = generateSecret()
      const saved = this.stillAuthenticated(
        await this.totp.savePending(
          session,
          sealSecret(this.key(), userId, secret),
          new Date(this.clock.now().getTime() + PENDING_MS),
          this.clock,
        ),
      )
      if (!saved) throw apiError(409, 'totp.alreadyEnabled')
      const encoded = base32Encode(secret)
      return { secret: encoded, otpauthUri: otpauthUri(encoded, user.email) }
    })
  }

  enable(session: TotpSession, code: string): Promise<{ recoveryCodes: string[] }> {
    const { userId } = session
    return this.attempts.run(userId, async () => {
      await this.unlockedUser(userId)
      const row = await this.totp.find(userId)
      if (row?.enabledAt) throw apiError(409, 'totp.alreadyEnabled')
      const now = this.clock.now()
      if (!row?.pendingExpiresAt || row.pendingExpiresAt.getTime() <= now.getTime()) {
        throw apiError(400, 'totp.setupExpired')
      }
      let usedStep: number | null = null
      await this.assertAccepted(
        userId,
        await this.limited(userId, () => {
          usedStep = this.matchingStep(userId, row.secretCiphertext, stripSpaces(code))
          return Promise.resolve(usedStep !== null)
        }),
      )
      const recoveryCodes = newRecoveryCodes()
      const enabled = this.stillAuthenticated(
        await this.totp.enable(
          session,
          {
            secretCiphertext: row.secretCiphertext,
            codeHashes: recoveryCodes.map(hashRecoveryCode),
            usedStep: usedStep!,
          },
          this.clock,
        ),
      )
      if (!enabled) throw apiError(400, 'totp.setupExpired')
      this.log('totp_enabled', userId)
      return { recoveryCodes }
    })
  }

  disable(session: TotpSession, password: string, code: string): Promise<void> {
    const { userId } = session
    return this.attempts.run(userId, async () => {
      await this.checkEnabledWithPassword(userId, password)
      await this.assertAccepted(userId, await this.verifySecondFactor(userId, code))
      this.stillAuthenticated(await this.totp.disable(session, this.clock))
      this.log('totp_disabled', userId)
    })
  }

  regenerateRecoveryCodes(
    session: TotpSession,
    password: string,
    code: string,
  ): Promise<{ recoveryCodes: string[] }> {
    const { userId } = session
    return this.attempts.run(userId, async () => {
      await this.checkEnabledWithPassword(userId, password)
      // 换码只认验证器：拿到一个恢复码的人不能借此换出一整组
      await this.assertAccepted(
        userId,
        await this.verifySecondFactor(userId, code, { totpOnly: true }),
      )
      const recoveryCodes = newRecoveryCodes()
      const replaced = this.stillAuthenticated(
        await this.totp.replaceRecoveryCodes(
          session,
          recoveryCodes.map(hashRecoveryCode),
          this.clock,
        ),
      )
      if (!replaced) throw apiError(409, 'totp.notEnabled')
      this.log('totp_recovery_codes_regenerated', userId)
      return { recoveryCodes }
    })
  }

  // 未确认的密钥超过 24 小时删除
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgePending(): Promise<void> {
    const before = new Date(this.clock.now().getTime() - PENDING_RETENTION_MS)
    // 定时任务抛出的错误会被框架连原文一起记下
    await this.totp
      .deletePendingExpiredBefore(before)
      .catch((error: unknown) => logFailure('purge_failed', error))
  }

  private stillAuthenticated<T>(written: T | null): T {
    if (written === null) throw apiError(401, 'auth.refreshExpired')
    return written
  }

  private async unlockedUser(userId: string): Promise<User> {
    const user = await this.users.findById(userId)
    if (user?.status !== 1) throw apiError(401, 'auth.refreshExpired')
    assertNotLocked(user, this.clock.now().getTime())
    return user
  }

  private async checkPassword(user: User, password: string): Promise<void> {
    if (!(await verifyPassword(password, user.passwordHash))) {
      await this.reject(user.id, 'totp.passwordWrong')
    }
  }

  private async checkEnabledWithPassword(userId: string, password: string): Promise<void> {
    await this.checkPassword(await this.unlockedUser(userId), password)
    if (!(await this.isEnabled(userId))) throw apiError(409, 'totp.notEnabled')
  }

  private async limited(
    userId: string,
    accept: () => Promise<boolean>,
  ): Promise<SecondFactorResult> {
    const attempts = await this.totp.reserveAttempt(userId, {
      now: this.clock.now(),
      windowMs: FAILURE_WINDOW_MS,
      limit: FAILURE_LIMIT,
    })
    if (attempts === null) return 'limited'
    if (await accept()) {
      await this.totp.releaseAttempt(userId, this.clock.now())
      return 'ok'
    }
    this.log('totp_code_rejected', userId)
    if (attempts === FAILURE_LIMIT) this.log('totp_limit_reached', userId)
    return 'wrong'
  }

  private async assertAccepted(userId: string, result: SecondFactorResult): Promise<void> {
    switch (result) {
      case 'ok':
        return
      case 'wrong':
        return this.reject(userId, 'totp.codeRejected')
      case 'limited':
        throw await this.tooManyError(userId)
      default:
        result satisfies never
    }
  }

  // 密码和验证码输错都计入账号的连续失败次数；用 400，401 留给会话失效
  private async reject(
    userId: string,
    key: 'totp.passwordWrong' | 'totp.codeRejected',
  ): Promise<never> {
    const now = this.clock.now().getTime()
    await this.users.recordLoginFailure(userId, new Date(now + LOCK_MS), new Date(now))
    throw apiError(400, key)
  }

  private matchingStep(userId: string, sealed: string, code: string): number | null {
    const secret = openSecret(this.key(), userId, sealed)
    return secret && matchStep(secret, code, this.clock.now())
  }

  private key(): Buffer {
    return Buffer.from(this.config.totpKey, 'hex')
  }

  private log(event: TotpEvent, userId: string): void {
    logger.log({ event, userId }, 'Totp')
  }
}
