import { type ExecutionContext, Injectable } from '@nestjs/common'
import {
  ThrottlerGuard,
  type ThrottlerLimitDetail,
  type ThrottlerModuleOptions,
} from '@nestjs/throttler'
import type { Request } from 'express'
import type { AuthConfig } from '../config'
import { apiError } from './api-exception.filter'
import { clientTracker } from './client-ip'

// 每个访客每分钟 10 次，发码、注册、登录、重置密码共用同一个额度，而不是默认的"每个接口各算各的"
export function authThrottleOptions({ originSecrets }: AuthConfig): ThrottlerModuleOptions {
  return {
    throttlers: [
      {
        name: 'default',
        ttl: 60_000,
        limit: 10,
        getTracker: (req) => clientTracker(req as Request, originSecrets.length > 0),
      },
    ],
    generateKey: (_context, tracker, name) => `auth:${name}:${tracker}`,
  }
}

@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  protected override throwThrottlingException(
    _context: ExecutionContext,
    { timeToBlockExpire }: ThrottlerLimitDetail,
  ): Promise<void> {
    throw apiError(429, 'rate.tooMany', undefined, timeToBlockExpire)
  }
}
