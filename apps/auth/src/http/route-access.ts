import type { AuthConfig } from '../config'
import { routeOf } from './path'

type Site = 'siteOrigin' | 'secretaryOrigin' | 'blogOrigin'

export type Origins = Pick<AuthConfig, Site>

export interface CrossOrigin {
  method: 'GET' | 'POST'
  sites: readonly Site[]
}

const ALL_SITES = ['siteOrigin', 'secretaryOrigin', 'blogOrigin'] as const

// 来源校验和跨域都读这张表；不在表里的路径只认主页地址、不开跨域
export const CROSS_ORIGIN: ReadonlyMap<string, CrossOrigin> = new Map<string, CrossOrigin>([
  ['/api/auth/refresh', { method: 'POST', sites: ALL_SITES }],
  ['/api/auth/logout', { method: 'POST', sites: ALL_SITES }],
  // 博客不放行：注销不可撤销
  ['/api/auth/account/delete', { method: 'POST', sites: ['siteOrigin', 'secretaryOrigin'] }],
  ['/api/auth/language', { method: 'POST', sites: ['siteOrigin', 'blogOrigin'] }],
  ['/api/auth/signed-in', { method: 'GET', sites: ['blogOrigin'] }],
])

// 只认 Bearer 访问令牌、不读 Cookie，跨站伪造不了；别的站的服务器调它时没有 Origin
export const BEARER_ONLY: ReadonlySet<string> = new Set([
  '/api/auth/nickname/sync',
  '/api/auth/language/sync',
])

export function crossOriginOf(path: string): CrossOrigin | undefined {
  return CROSS_ORIGIN.get(routeOf(path))
}

export function allowedOrigins(path: string, config: Origins): string[] {
  const sites = crossOriginOf(path)?.sites ?? (['siteOrigin'] as const)
  return sites.map((site) => config[site])
}
