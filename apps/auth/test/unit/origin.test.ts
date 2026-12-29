import { timingSafeEqual } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import type { Request, Response } from 'express'
import { originMiddleware } from '../../src/http/origin.middleware'
import { originSecretMatcher } from '../../src/http/origin-secret.middleware'
import { allowedOrigins, crossOriginOf } from '../../src/http/route-access'

// 包一层只为了数调用次数，比较本身仍是真的 timingSafeEqual
vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>()
  return { ...actual, timingSafeEqual: vi.fn(actual.timingSafeEqual) }
})

const config = {
  siteOrigin: 'https://curryxu.com',
  secretaryOrigin: 'https://mysecretary.curryxu.com',
  blogOrigin: 'https://blog.curryxu.com',
}
const ALL = [config.siteOrigin, config.secretaryOrigin, config.blogOrigin]

describe('网页写请求的来源校验', () => {
  it.each([
    ['/api/auth/refresh', 'POST', ALL],
    ['/API/Auth/Refresh', 'POST', ALL],
    ['/api/auth/logout', 'POST', ALL],
    ['/api/auth/logout/', 'POST', ALL],
    ['/api/auth/account/delete', 'POST', [config.siteOrigin, config.secretaryOrigin]],
    ['/API/Auth/Account/Delete', 'POST', [config.siteOrigin, config.secretaryOrigin]],
    ['/api/auth/account/delete/', 'POST', [config.siteOrigin, config.secretaryOrigin]],
    ['/api/auth/language', 'POST', [config.siteOrigin, config.blogOrigin]],
    ['/API/Auth/Language/', 'POST', [config.siteOrigin, config.blogOrigin]],
    ['/api/auth/signed-in', 'GET', [config.blogOrigin]],
    ['/API/Auth/Signed-In/', 'GET', [config.blogOrigin]],
  ])('跨域访问只开放给列明的接口：%s 只许 %s', (path, method, origins) => {
    expect(crossOriginOf(path)?.method).toBe(method)
    expect(allowedOrigins(path, config)).toEqual(origins)
  })

  it.each([
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/password/reset',
    '/api/auth/email/send-code',
    '/api/auth/refresh/more',
    '/api/auth/refresh//',
    '/api/auth/xrefresh',
    '/x/api/auth/logout',
    '/api/auth/language/sync',
    '/api/auth/language//',
    '/api/auth/nickname',
  ])('子站可续期但不能登录：%s 只接受自己的地址', (path) => {
    expect(crossOriginOf(path)).toBeUndefined()
    expect(allowedOrigins(path, config)).toEqual([config.siteOrigin])
  })
})

describe('网页写请求的来源校验：只认访问令牌的接口除外', () => {
  function passes(path: string): boolean {
    const next = vi.fn()
    const res = { status: () => res, json: () => res } as unknown as Response
    originMiddleware(config)({ method: 'POST', path, headers: {} } as Request, res, next)
    return next.mock.calls.length > 0
  }

  it.each([
    '/api/auth/nickname/sync',
    '/API/Auth/Nickname/Sync/',
    '/api/auth/language/sync',
    '/API/Auth/Language/Sync/',
  ])('%s 不带 Origin 放行', (path) => {
    expect(passes(path)).toBe(true)
  })

  it.each([
    '/api/auth/nickname',
    '/api/auth/nickname/sync/more',
    '/api/auth/nickname/sync//',
    '/x/api/auth/nickname/sync',
    '/api/auth/language',
    '/api/auth/language/sync/more',
    '/api/legal/agree',
  ])('%s 不带 Origin 仍是 403', (path) => {
    expect(passes(path)).toBe(false)
  })
})

describe('拒绝绕过 CloudFront 的请求', () => {
  const OLD = 'old-origin-secret-0123456789abcdef'
  const NEW = 'new-origin-secret-0123456789abcdef'

  it.each([
    ['缺失', undefined],
    ['错误', 'not-the-origin-secret'],
    ['空串', ''],
    ['只是前缀', OLD.slice(0, 20)],
    ['两行合并', `${OLD}, ${OLD}`],
    ['数组', [OLD, OLD]],
  ])('直连被拒绝：密钥%s', (_name, provided) => {
    expect(originSecretMatcher([OLD])(provided)).toBe(false)
  })

  it('健康检查与换密钥：新旧密钥都接受，撤下后旧的失效', () => {
    const rotating = originSecretMatcher([OLD, NEW])
    expect(rotating(OLD)).toBe(true)
    expect(rotating(NEW)).toBe(true)
    expect(originSecretMatcher([NEW])(OLD)).toBe(false)
  })

  it('健康检查与换密钥：第一个匹配也比完全部密钥', () => {
    const matches = originSecretMatcher([OLD, NEW])
    vi.mocked(timingSafeEqual).mockClear()
    expect(matches(OLD)).toBe(true)
    expect(timingSafeEqual).toHaveBeenCalledTimes(2)
  })
})
