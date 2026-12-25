import type { CookieOptions, Request, Response } from 'express'
import type { AuthConfig } from '../config'

type CookieConfig = Pick<AuthConfig, 'siteOrigin' | 'cookieDomain'>

const ACCESS_COOKIE = 'cx_access'
const REFRESH_COOKIE = 'cx_refresh'
const ACCESS_MAX_AGE_MS = 900 * 1000
// 只决定浏览器留多久；会话实际 30 天有效，由服务端判断
const REFRESH_MAX_AGE_MS = 400 * 24 * 60 * 60 * 1000

// 下发和清除共用：浏览器按名字、Domain、Path 认 Cookie，不一致就清不掉
function accessOptions({ siteOrigin, cookieDomain }: CookieConfig): CookieOptions {
  return {
    path: '/',
    domain: cookieDomain,
    httpOnly: true,
    secure: siteOrigin.startsWith('https:'),
    sameSite: 'lax',
  }
}

// 不带 Domain：刷新令牌只发给登录服务所在的主机
function refreshOptions({ siteOrigin }: CookieConfig): CookieOptions {
  return {
    path: '/api/auth',
    httpOnly: true,
    secure: siteOrigin.startsWith('https:'),
    sameSite: 'strict',
  }
}

export function readCookie(req: Request, name: string): string | undefined {
  const prefix = `${name}=`
  const pair = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
  if (pair === undefined) return undefined
  try {
    return decodeURIComponent(pair.slice(prefix.length)) || undefined
  } catch {
    return undefined
  }
}

export function setAccessCookie(res: Response, token: string, config: CookieConfig): void {
  res.cookie(ACCESS_COOKIE, token, { ...accessOptions(config), maxAge: ACCESS_MAX_AGE_MS })
}

export function setRefreshCookie(res: Response, token: string, config: CookieConfig): void {
  res.cookie(REFRESH_COOKIE, token, { ...refreshOptions(config), maxAge: REFRESH_MAX_AGE_MS })
}

export function clearAccessCookie(res: Response, config: CookieConfig): void {
  res.clearCookie(ACCESS_COOKIE, accessOptions(config))
}

export function clearSessionCookies(res: Response, config: CookieConfig): void {
  clearAccessCookie(res, config)
  res.clearCookie(REFRESH_COOKIE, refreshOptions(config))
}
