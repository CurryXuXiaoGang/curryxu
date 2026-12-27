import { Injectable } from '@nestjs/common'
import { DataSource, LessThan } from 'typeorm'
import { Session } from '../entities/session.entity'

export interface NewSession {
  userId: string
  passwordHash: string
  tokenHash: string
  expiresAt: Date
}

// null：账号改了密码、被封禁或已删除；code_required：已开启两步验证但本次没核对过验证码
export type InsertResult = { mfa: boolean } | 'code_required' | null

@Injectable()
export class SessionRepository {
  constructor(private readonly dataSource: DataSource) {}

  // 核对账号和插入会话必须在同一个事务里：FOR SHARE 挡住并发的改密、封禁和两步验证开关，
  // 否则它们可能在核对之后、插入之前完成，留下一个删不掉的旧密码会话或过期的通过标记。
  // 开启状态要在拿到锁之后另起语句读：同一条语句的子查询仍用等锁前的快照
  insertIfUnchanged(session: NewSession, codeChecked: boolean, now: Date): Promise<InsertResult> {
    return this.dataSource.transaction(async (manager) => {
      const users = await manager.query<unknown[]>(
        'SELECT 1 FROM users WHERE id = $1 AND password_hash = $2 AND status = 1 FOR SHARE',
        [session.userId, session.passwordHash],
      )
      if (users.length === 0) return null
      const totp = await manager.query<unknown[]>(
        'SELECT 1 FROM user_totp WHERE user_id = $1 AND enabled_at IS NOT NULL',
        [session.userId],
      )
      const enabled = totp.length > 0
      if (enabled && !codeChecked) return 'code_required'
      await manager.query(
        `INSERT INTO auth_sessions (user_id, token_hash, expires_at, mfa_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $5)`,
        [session.userId, session.tokenHash, session.expiresAt, enabled ? now : null, now],
      )
      return { mfa: enabled }
    })
  }

  findByTokenHash(tokenHash: string): Promise<Session | null> {
    return this.repo().findOne({ where: { tokenHash }, relations: { user: true } })
  }

  // 返回 null：会话已被删除或刚好到期。通过标记取自续期这条语句：
  // 查到会话之后两步验证可能已被关闭，用先前读到的值会签出带 amr 的新令牌
  async extend(
    { id, userId }: Pick<Session, 'id' | 'userId'>,
    expiresAt: Date,
    now: Date,
  ): Promise<{ mfa: boolean } | null> {
    const [rows] = await this.dataSource.query<[{ mfa: boolean }[], number]>(
      `UPDATE auth_sessions SET expires_at = $3, updated_at = $4
        WHERE id = $1 AND user_id = $2 AND expires_at > $4
       RETURNING mfa_at IS NOT NULL AS mfa`,
      [id, userId, expiresAt, now],
    )
    return rows[0] ?? null
  }

  async deleteByTokenHash(tokenHash: string): Promise<void> {
    await this.repo().delete({ tokenHash })
  }

  async deleteExpiredBefore(now: Date): Promise<void> {
    await this.repo().delete({ expiresAt: LessThan(now) })
  }

  private repo() {
    return this.dataSource.getRepository(Session)
  }
}
