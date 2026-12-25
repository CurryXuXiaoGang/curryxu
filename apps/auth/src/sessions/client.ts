import type { Request } from 'express'

export function isApp(req: Request): boolean {
  return req.headers['x-client'] === 'app'
}
