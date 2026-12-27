import type { NextFunction, Request, Response } from 'express'
import type { AuthConfig } from '../config'
import { isApp } from '../sessions/client'
import { sendApiError } from './api-exception.filter'
import { routeOf } from './path'

type Origins = Pick<AuthConfig, 'siteOrigin' | 'secretaryOrigin' | 'blogOrigin'>

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export function isAuthPath(path: string, name: 'refresh' | 'logout' | 'account/delete'): boolean {
  return routeOf(path) === `/api/auth/${name}`
}

export function allowedOrigins(path: string, config: Origins): string[] {
  if (isAuthPath(path, 'refresh') || isAuthPath(path, 'logout')) {
    return [config.siteOrigin, config.secretaryOrigin, config.blogOrigin]
  }
  // 博客不放行：注销不可撤销
  if (isAuthPath(path, 'account/delete')) return [config.siteOrigin, config.secretaryOrigin]
  return [config.siteOrigin]
}

// App 不读 Cookie，没有跨站伪造的问题，也发不出 Origin
export function originMiddleware(config: Origins) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { origin } = req.headers
    if (
      SAFE_METHODS.has(req.method) ||
      isApp(req) ||
      // 只认 Bearer 访问令牌、不读 Cookie，跨站伪造不了；秘书的服务器调它时没有 Origin
      routeOf(req.path) === '/api/auth/nickname/sync' ||
      (origin !== undefined && allowedOrigins(req.path, config).includes(origin))
    ) {
      next()
    } else {
      sendApiError(res, 403, 'request.forbidden')
    }
  }
}
