import { createHash, randomBytes } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import { CLOCK, type Clock } from '../clock'
import type { User } from '../entities/user.entity'
import { AccessTokenService } from '../tokens/access-token.service'
import { SessionRepository } from './session.repository'

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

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
        tokenHash: createHash('sha256').update(refreshToken).digest('hex'),
        expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
      },
      now,
    )
    if (!created) return null
    return { accessToken: await this.accessTokens.sign(user), refreshToken }
  }
}
