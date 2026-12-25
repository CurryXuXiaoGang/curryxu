import type { NextFunction, Request, Response } from 'express'

// 响应带账号数据或令牌，CDN 和浏览器都不得保存
export function noStoreMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store')
  next()
}
