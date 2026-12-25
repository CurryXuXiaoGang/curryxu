import { Injectable } from '@nestjs/common'
import { DataSource } from 'typeorm'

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
}
