import { isIP } from 'node:net'
import { normalizeIp } from '@nestjs/throttler'
import type { Request } from 'express'

// 回源时链路是 [访客自带…, 访客地址, CloudFront 节点]，只有右数第二项是访客改不了的。
// 没有回源密钥就没法确认请求经过了 CloudFront，整个头都不可信
export function clientTracker(
  req: Pick<Request, 'headers' | 'ip'>,
  hasOriginSecrets: boolean,
): string {
  const header = req.headers['x-forwarded-for']
  if (hasOriginSecrets && typeof header === 'string') {
    const visitor = header.split(',').at(-2)?.trim()
    if (visitor && isIP(visitor)) return normalizeIp(visitor)
  }
  return normalizeIp(req.ip ?? '')
}
