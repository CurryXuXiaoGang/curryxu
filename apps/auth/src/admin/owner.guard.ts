import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import type { Request } from 'express'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import { apiError } from '../http/api-exception.filter'
import { isApp } from '../sessions/client'
import { readCookie } from '../sessions/cookies'
import { SessionService } from '../sessions/session.service'

export type OwnerRequest = Request & { ownerId?: string }

// 别人一律拿到和不存在的接口一样的 404，所以这里除了站长本人不给任何区别。
// 只读会话：不续期、不写不清 Cookie
@Injectable()
export class OwnerGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<OwnerRequest>()
    const owner = this.config.ownerAccountId
    const token = isApp(req) ? undefined : readCookie(req, 'cx_refresh')
    if (owner === undefined || token === undefined) throw new NotFoundException()
    const found = await this.sessions.find(token)
    if (found?.user.id !== owner) throw new NotFoundException()
    if (found.session.mfaAt === null) {
      throw apiError(403, 'request.forbidden', undefined, undefined, { mfaRequired: true })
    }
    req.ownerId = found.user.id
    return true
  }
}
