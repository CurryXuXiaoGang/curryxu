import type { Origins } from '../config/origins'

const MAX_LENGTH = 2048
// 登录后回到这些地址会成环，或者打开的不是页面
const FORBIDDEN_AT_HOME = /^\/+(?:login|register|forgot-password|api(?:\/.*)?)\/*$/is

/** 返回规范化后的 href；不合法为 null。跳转要用返回值，不要用原字符串 */
export function parseNext(search: string, origins: Origins): string | null {
  const raw = new URLSearchParams(search).get('next')
  if (!raw || raw.length > MAX_LENGTH) return null
  try {
    // 不带 base：相对地址和 //host 在这里抛异常
    const url = new URL(raw)
    // blob: 地址的 origin 是内层地址的，所以协议要单独看
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    if (url.username || url.password) return null
    if (!Object.values(origins).includes(url.origin)) return null
    if (url.origin === origins.home && FORBIDDEN_AT_HOME.test(decodeURIComponent(url.pathname))) {
      return null
    }
    return url.href
  } catch {
    return null
  }
}

export function withNext(path: string, next: string | null): string {
  if (next === null) return path
  return `${path}${path.includes('?') ? '&' : '?'}next=${encodeURIComponent(next)}`
}
