import { Injectable } from '@nestjs/common'
import { DataSource, LessThan, MoreThan } from 'typeorm'
import { Session } from '../entities/session.entity'

export interface NewSession {
  userId: string
  passwordHash: string
  tokenHash: string
  expiresAt: Date
}

@Injectable()
export class SessionRepository {
  constructor(private readonly dataSource: DataSource) {}

  // 核对账号和插入会话必须是一条语句：FOR SHARE 挡住并发的改密和封禁，
  // 否则它们可能在核对之后、插入之前完成，留下一个删不掉的旧密码会话
  async insertIfUnchanged(session: NewSession, now: Date): Promise<boolean> {
    const rows = await this.dataSource.query<unknown[]>(
      `INSERT INTO auth_sessions (user_id, token_hash, expires_at, created_at, updated_at)
       SELECT id, $3, $4, $5, $5 FROM users
        WHERE id = $1 AND password_hash = $2 AND status = 1
          FOR SHARE
       RETURNING id`,
      [session.userId, session.passwordHash, session.tokenHash, session.expiresAt, now],
    )
    return rows.length > 0
  }

  findByTokenHash(tokenHash: string): Promise<Session | null> {
    return this.repo().findOne({ where: { tokenHash }, relations: { user: true } })
  }

  // 返回 false：会话已被删除或刚好到期
  async extend(
    { id, userId }: Pick<Session, 'id' | 'userId'>,
    expiresAt: Date,
    now: Date,
  ): Promise<boolean> {
    const result = await this.repo().update(
      { id, userId, expiresAt: MoreThan(now) },
      { expiresAt, updatedAt: now },
    )
    return !!result.affected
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
