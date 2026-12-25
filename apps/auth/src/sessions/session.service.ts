import { createHash, randomBytes } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import { CLOCK, type Clock } from '../clock'
import type { Session } from '../entities/session.entity'
import type { User } from '../entities/user.entity'
import { AccessTokenService } from '../tokens/access-token.service'
import { SessionRepository } from './session.repository'

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export interface SessionTokens {
  accessToken: string
  refreshToken: string
}

@Injectable()
export class SessionService {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly accessTokens: AccessTokenService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  // 返回 null：读到 user 之后账号改了密码、被封禁或已删除
  async create(user: User): Promise<SessionTokens | null> {
    const refreshToken = randomBytes(32).toString('base64url')
    const now = this.clock.now()
    const created = await this.sessions.insertIfUnchanged(
      {
        userId: user.id,
        passwordHash: user.passwordHash,
        tokenHash: hashToken(refreshToken),
        expiresAt: this.expiryFrom(now),
      },
      now,
    )
    if (!created) return null
    return { accessToken: await this.signAccessToken(user), refreshToken }
  }

  // 过期或账号非正常返回 null；只读，不延长会话
  async find(token: string): Promise<{ session: Session; user: User } | null> {
    const session = await this.sessions.findByTokenHash(hashToken(token))
    const user = session?.user
    if (!session || !user || user.status !== 1) return null
    if (session.expiresAt.getTime() <= this.clock.now().getTime()) return null
    return { session, user }
  }

  extend(sessionId: string): Promise<boolean> {
    const now = this.clock.now()
    return this.sessions.extend(sessionId, this.expiryFrom(now), now)
  }

  revoke(token: string): Promise<void> {
    return this.sessions.deleteByTokenHash(hashToken(token))
  }

  purgeExpired(): Promise<void> {
    return this.sessions.deleteExpiredBefore(this.clock.now())
  }

  signAccessToken(user: User): Promise<string> {
    return this.accessTokens.sign(user)
  }

  private expiryFrom(now: Date): Date {
    return new Date(now.getTime() + SESSION_TTL_MS)
  }
}
