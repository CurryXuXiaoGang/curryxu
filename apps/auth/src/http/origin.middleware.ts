import type { NextFunction, Request, Response } from 'express'
import { isApp } from '../sessions/client'
import { sendApiError } from './api-exception.filter'
import { routeOf } from './path'
import { allowedOrigins, BEARER_ONLY, type Origins } from './route-access'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

// App 不读 Cookie，没有跨站伪造的问题，也发不出 Origin
export function originMiddleware(config: Origins) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { origin } = req.headers
    if (
      SAFE_METHODS.has(req.method) ||
      isApp(req) ||
      BEARER_ONLY.has(routeOf(req.path)) ||
      (origin !== undefined && allowedOrigins(req.path, config).includes(origin))
    ) {
      next()
    } else {
      sendApiError(res, 403, 'request.forbidden')
    }
  }
}
