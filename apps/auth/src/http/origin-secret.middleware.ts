import { createHash, timingSafeEqual } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import { sendApiError } from './api-exception.filter'
import { routeOf } from './path'

const HEADER = 'x-origin-verify'
const PROBES = new Set(['/healthz', '/readyz'])

const sha256 = (value: string): Buffer => createHash('sha256').update(value).digest()

// 先取摘要再比：两边长度固定，耗时不随密钥内容或长度变化；每个密钥都比，不提前退出
export function originSecretMatcher(secrets: string[]): (provided: unknown) => boolean {
  const known = secrets.map(sha256)
  return (provided) => {
    if (typeof provided !== 'string') return false
    const digest = sha256(provided)
    let matched = false
    for (const secret of known) {
      if (timingSafeEqual(digest, secret)) matched = true
    }
    return matched
  }
}

// 只有 CloudFront 知道密钥；没配密钥只出现在本地环境（启动校验保证）
export function originSecretMiddleware(secrets: string[]) {
  const matches = originSecretMatcher(secrets)
  return (req: Request, res: Response, next: NextFunction): void => {
    if (secrets.length === 0 || PROBES.has(routeOf(req.path)) || matches(req.headers[HEADER])) {
      next()
    } else {
      sendApiError(res, 403, 'request.forbidden')
    }
  }
}
