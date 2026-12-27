import { Injectable } from '@nestjs/common'
import { DataSource, type EntityManager, IsNull, LessThan } from 'typeorm'
import type { Clock } from '../clock'
import { RecoveryCode } from '../entities/recovery-code.entity'
import { UserTotp } from '../entities/user-totp.entity'

// 发起写操作的网页会话
export interface TotpSession {
  userId: string
  sessionId: string
}

// 写方法返回 null：拿到账号锁时会话已经失效，什么都没改
@Injectable()
export class TotpRepository {
  constructor(private readonly dataSource: DataSource) {}

  find(userId: string): Promise<UserTotp | null> {
    return this.dataSource.getRepository(UserTotp).findOneBy({ userId })
  }

  countUnusedRecoveryCodes(userId: string): Promise<number> {
    return this.dataSource.getRepository(RecoveryCode).countBy({ userId, usedAt: IsNull() })
  }

  // 返回 false：已经开启。覆盖未确认的行时不动输错次数，否则重新取密钥就能清零
  savePending(
    session: TotpSession,
    secretCiphertext: string,
    expiresAt: Date,
    clock: Clock,
  ): Promise<boolean | null> {
    return this.inSession(session, clock, async (manager, now) => {
      const rows = await manager.query<unknown[]>(
        `INSERT INTO user_totp (user_id, secret_ciphertext, pending_expires_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $4)
         ON CONFLICT (user_id) DO UPDATE
           SET secret_ciphertext = $2, pending_expires_at = $3, created_at = $4, updated_at = $4
           WHERE user_totp.enabled_at IS NULL
         RETURNING user_id`,
        [session.userId, secretCiphertext, expiresAt, now],
      )
      return rows.length > 0
    })
  }

  // 返回 false：密钥在核对之后被换掉、删掉或已经开启
  enable(
    session: TotpSession,
    { secretCiphertext, codeHashes }: { secretCiphertext: string; codeHashes: string[] },
    clock: Clock,
  ): Promise<boolean | null> {
    const { userId, sessionId } = session
    return this.inSession(session, clock, async (manager, now) => {
      const { affected } = await manager.update(
        UserTotp,
        { userId, secretCiphertext, enabledAt: IsNull() },
        { enabledAt: now, pendingExpiresAt: null, updatedAt: now },
      )
      if (!affected) return false
      await this.insertRecoveryCodes(manager, userId, codeHashes, now)
      await manager.query(
        'UPDATE auth_sessions SET mfa_at = $3, updated_at = $3 WHERE id = $1 AND user_id = $2',
        [sessionId, userId, now],
      )
      return true
    })
  }

  // 返回 false：两步验证没有开启
  replaceRecoveryCodes(
    session: TotpSession,
    codeHashes: string[],
    clock: Clock,
  ): Promise<boolean | null> {
    const { userId } = session
    return this.inSession(session, clock, async (manager, now) => {
      const rows = await manager.query<unknown[]>(
        'SELECT 1 FROM user_totp WHERE user_id = $1 AND enabled_at IS NOT NULL',
        [userId],
      )
      if (rows.length === 0) return false
      await manager.delete(RecoveryCode, { userId })
      await this.insertRecoveryCodes(manager, userId, codeHashes, now)
      return true
    })
  }

  disable(session: TotpSession, clock: Clock): Promise<boolean | null> {
    const { userId } = session
    return this.inSession(session, clock, async (manager, now) => {
      await manager.delete(RecoveryCode, { userId })
      await manager.delete(UserTotp, { userId })
      await manager.query(
        'UPDATE auth_sessions SET mfa_at = NULL, updated_at = $2 WHERE user_id = $1 AND mfa_at IS NOT NULL',
        [userId, now],
      )
      return true
    })
  }

  // 一条语句完成核对和作废，并发提交同一个码只有一个成功
  async consumeRecoveryCode(userId: string, codeHash: string, now: Date): Promise<boolean> {
    const { affected } = await this.dataSource
      .getRepository(RecoveryCode)
      .update({ userId, codeHash, usedAt: IsNull() }, { usedAt: now, updatedAt: now })
    return !!affected
  }

  async deletePendingExpiredBefore(before: Date): Promise<void> {
    await this.dataSource
      .getRepository(UserTotp)
      .delete({ enabledAt: IsNull(), pendingExpiresAt: LessThan(before) })
  }

  // 先锁账号行：和注销、重置密码一样按「账号 → 其他表」的顺序加锁，不会互相死锁。
  // 请求进来之后会话可能已被重置密码删掉或到期，拿到锁后再核对，时间也在锁后取
  private inSession<T>(
    { userId, sessionId }: TotpSession,
    clock: Clock,
    work: (manager: EntityManager, now: Date) => Promise<T>,
  ): Promise<T | null> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE', [userId])
      const now = clock.now()
      const sessions = await manager.query<unknown[]>(
        'SELECT 1 FROM auth_sessions WHERE id = $1 AND user_id = $2 AND expires_at > $3',
        [sessionId, userId, now],
      )
      return sessions.length === 0 ? null : work(manager, now)
    })
  }

  private async insertRecoveryCodes(
    manager: EntityManager,
    userId: string,
    codeHashes: string[],
    now: Date,
  ): Promise<void> {
    await manager.insert(
      RecoveryCode,
      codeHashes.map((codeHash) => ({ userId, codeHash, createdAt: now, updatedAt: now })),
    )
  }
}
