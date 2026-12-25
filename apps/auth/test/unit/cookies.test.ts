import { ExpressAdapter } from '@nestjs/platform-express'
import type { Express, Request, Response } from 'express'
import supertest from 'supertest'
import { describe, expect, it } from 'vitest'
import {
  clearAccessCookie,
  clearSessionCookies,
  readCookie,
  setAccessCookie,
  setRefreshCookie,
} from '../../src/sessions/cookies'

const ONLINE = { siteOrigin: 'https://curryxu.com', cookieDomain: 'curryxu.com' }
const LOCAL = { siteOrigin: 'http://localhost:5174', cookieDomain: undefined }

async function setCookies(write: (res: Response) => void): Promise<string[]> {
  const app = new ExpressAdapter().getInstance<Express>()
  app.get('/', (_req, res) => {
    write(res)
    res.end()
  })
  const res = await supertest(app).get('/')
  return res.get('Set-Cookie') ?? []
}

// Express 会在 Max-Age 之外另写一个等价的 Expires，它的值随当前时间变，不参与逐项比较
function attributes(header: string): string[] {
  return header
    .split('; ')
    .filter((part) => !part.startsWith('Expires='))
    .sort()
}

const issue = (config: typeof ONLINE | typeof LOCAL) =>
  setCookies((res) => {
    setAccessCookie(res, 'access-value', config)
    setRefreshCookie(res, 'refresh-value', config)
  })

describe('网页会话 Cookie 的属性', () => {
  it('线上配置下登录', async () => {
    const [access, refresh] = await issue(ONLINE)

    expect(attributes(access)).toEqual(
      [
        'cx_access=access-value',
        'Domain=curryxu.com',
        'Path=/',
        'HttpOnly',
        'Secure',
        'SameSite=Lax',
        'Max-Age=900',
      ].sort(),
    )
    expect(attributes(refresh)).toEqual(
      [
        'cx_refresh=refresh-value',
        'Path=/api/auth',
        'HttpOnly',
        'Secure',
        'SameSite=Strict',
        'Max-Age=34560000',
      ].sort(),
    )
  })

  it('本机配置下登录', async () => {
    const [access, refresh] = await issue(LOCAL)

    expect(attributes(access)).toEqual(
      ['cx_access=access-value', 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=900'].sort(),
    )
    expect(attributes(refresh)).toEqual(
      [
        'cx_refresh=refresh-value',
        'Path=/api/auth',
        'HttpOnly',
        'SameSite=Strict',
        'Max-Age=34560000',
      ].sort(),
    )
  })

  it.each([
    ['线上', ONLINE, ['Domain=curryxu.com', 'Secure'], ['Secure']],
    ['本机', LOCAL, [], []],
  ])('会话失效时清除：%s配置', async (_name, config, accessExtra, refreshExtra) => {
    const [access, refresh] = await setCookies((res) => clearSessionCookies(res, config))

    for (const header of [access, refresh]) {
      expect(header).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT')
    }
    expect(attributes(access)).toEqual(
      ['cx_access=', 'Path=/', 'HttpOnly', 'SameSite=Lax', ...accessExtra].sort(),
    )
    expect(attributes(refresh)).toEqual(
      ['cx_refresh=', 'Path=/api/auth', 'HttpOnly', 'SameSite=Strict', ...refreshExtra].sort(),
    )
  })

  it('会话失效时清除：只清访问令牌时保留 cx_refresh', async () => {
    const headers = await setCookies((res) => clearAccessCookie(res, ONLINE))

    expect(headers).toHaveLength(1)
    expect(headers[0]).toMatch(/^cx_access=;/)
  })

  it.each([
    [undefined, undefined],
    ['', undefined],
    ['cx_refresh=abc', 'abc'],
    ['a=1; cx_refresh=abc; b=2', 'abc'],
    ['xcx_refresh=no; cx_refresh=yes', 'yes'],
    ['cx_refresh', undefined],
    ['cx_refresh=%E0%A4%A', undefined],
  ])('两种客户端的令牌传递：从 Cookie 头 %j 读出 %j', (cookie, expected) => {
    const req = { headers: { cookie } } as Request
    expect(readCookie(req, 'cx_refresh')).toBe(expected)
  })
})
