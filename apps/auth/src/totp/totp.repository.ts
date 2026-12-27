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
    {
      secretCiphertext,
      codeHashes,
      usedStep,
    }: { secretCiphertext: string; codeHashes: string[]; usedStep: number },
    clock: Clock,
  ): Promise<boolean | null> {
    const { userId, sessionId } = session
    return this.inSession(session, clock, async (manager, now) => {
      const { affected } = await manager.update(
        UserTotp,
        { userId, secretCiphertext, enabledAt: IsNull() },
        // 开启用掉的验证码和开启一起记下：之后任何操作都不再接受它
        { enabledAt: now, pendingExpiresAt: null, lastUsedStep: String(usedStep), updatedAt: now },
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

  // 先占一次再比对，并发请求才突破不了上限。固定窗口：过期后从这一次重新起算。
  // 返回占用后的次数；null 表示窗口内已经用满
  async reserveAttempt(
    userId: string,
    { now, windowMs, limit }: { now: Date; windowMs: number; limit: number },
  ): Promise<number | null> {
    const expired = '(failed_window_started_at IS NULL OR failed_window_started_at <= $2)'
    const [rows] = await this.dataSource.query<[{ failed_count: number }[], number]>(
      `UPDATE user_totp SET
         failed_count = CASE WHEN ${expired} THEN 1 ELSE failed_count + 1 END,
         failed_window_started_at = CASE WHEN ${expired} THEN $3::timestamptz ELSE failed_window_started_at END,
         updated_at = $3
       WHERE user_id = $1 AND (${expired} OR failed_count < $4)
       RETURNING failed_count`,
      [userId, new Date(now.getTime() - windowMs), now, limit],
    )
    return rows[0]?.failed_count ?? null
  }

  // 比对正确：退回占用。窗口从第一次输错起算，没有错误记录时不能留下起点
  async releaseAttempt(userId: string, now: Date): Promise<void> {
    await this.dataSource.query(
      `UPDATE user_totp SET
         failed_count = failed_count - 1,
         failed_window_started_at = CASE WHEN failed_count = 1 THEN NULL ELSE failed_window_started_at END,
         updated_at = $2
       WHERE user_id = $1 AND failed_count > 0`,
      [userId, now],
    )
  }

  // 返回 false：这个时段或更晚时段的验证码已经用过
  async claimStep(userId: string, step: number, now: Date): Promise<boolean> {
    const [, affected] = await this.dataSource.query<[unknown[], number]>(
      `UPDATE user_totp SET last_used_step = $2, updated_at = $3
        WHERE user_id = $1 AND (last_used_step IS NULL OR last_used_step < $2)`,
      [userId, step, now],
    )
    return affected > 0
  }

  async deletePendingExpiredBefore(before: Date): Promise<void> {
    await this.dataSource
      .getRepository(UserTotp)
      .delete({ enabledAt: IsNull(), pendingExpiresAt: LessThan(before) })
  }

  // 以下两个方法只给运维命令 totp-reset.ts 用。按邮箱的 SHA-256 找账号，邮箱本身不传进来
  async findUserIdByEmailHash(emailHash: string): Promise<string | null> {
    const rows = await this.dataSource.query<{ id: string }[]>(
      `SELECT id FROM users WHERE encode(sha256(convert_to(email, 'UTF8')), 'hex') = $1`,
      [emailHash],
    )
    return rows[0]?.id ?? null
  }

  // 返回 false：账号刚好被删掉。先改账号行（同时解除锁定）：它和建会话时的 FOR SHARE 互斥，
  // 之后的删除才能看到所有会话
  clearByOperator(userId: string, now: Date): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const [, affected] = await manager.query<[unknown[], number]>(
        'UPDATE users SET failed_login_count = 0, locked_until = NULL, updated_at = $2 WHERE id = $1',
        [userId, now],
      )
      if (affected === 0) return false
      await manager.delete(RecoveryCode, { userId })
      await manager.delete(UserTotp, { userId })
      await manager.query('DELETE FROM auth_sessions WHERE user_id = $1', [userId])
      return true
    })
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
