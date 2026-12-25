import type { NextFunction, Request, Response } from 'express'
import type { AuthConfig } from '../config'
import { allowedOrigins, isAuthPath } from './origin.middleware'

// 响应头在处理请求之前写好，错误应答才同样带得上；请求头不放行 X-Client，跨域网页冒充不了 App
export function corsMiddleware(config: AuthConfig) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { origin } = req.headers
    const shared =
      isAuthPath(req.path, 'refresh') ||
      isAuthPath(req.path, 'logout') ||
      isAuthPath(req.path, 'account/delete')
    if (!shared || origin === undefined || !allowedOrigins(req.path, config).includes(origin)) {
      next()
      return
    }
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'POST')
    res.vary('Origin')
    if (req.method === 'OPTIONS') res.status(204).end()
    else next()
  }
}
