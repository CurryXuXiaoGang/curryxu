import { timingSafeEqual } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import type { Request, Response } from 'express'
import { allowedOrigins, isAuthPath, originMiddleware } from '../../src/http/origin.middleware'
import { originSecretMatcher } from '../../src/http/origin-secret.middleware'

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
  it.each(['/api/auth/refresh', '/api/auth/logout', '/API/Auth/Refresh', '/api/auth/logout/'])(
    '子站可续期但不能登录：%s 接受三个站',
    (path) => {
      expect(allowedOrigins(path, config)).toEqual(ALL)
    },
  )

  it.each([
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/password/reset',
    '/api/auth/email/send-code',
    '/api/auth/refresh/more',
    '/api/auth/refresh//',
    '/api/auth/xrefresh',
    '/x/api/auth/logout',
  ])('子站可续期但不能登录：%s 只接受自己的地址', (path) => {
    expect(allowedOrigins(path, config)).toEqual([config.siteOrigin])
  })

  it.each(['/api/auth/account/delete', '/API/Auth/Account/Delete', '/api/auth/account/delete/'])(
    '博客不能注销账号：%s 只接受自己和秘书的地址',
    (path) => {
      expect(allowedOrigins(path, config)).toEqual([config.siteOrigin, config.secretaryOrigin])
    },
  )

  it('名单随配置变化：路径判定忽略大小写与结尾斜杠', () => {
    expect(isAuthPath('/API/AUTH/REFRESH/', 'refresh')).toBe(true)
    expect(isAuthPath('/api/auth/logout', 'refresh')).toBe(false)
  })
})

describe('网页写请求的来源校验：只认访问令牌的接口除外', () => {
  function passes(path: string): boolean {
    const next = vi.fn()
    const res = { status: () => res, json: () => res } as unknown as Response
    originMiddleware(config)({ method: 'POST', path, headers: {} } as Request, res, next)
    return next.mock.calls.length > 0
  }

  it.each(['/api/auth/nickname/sync', '/API/Auth/Nickname/Sync/'])(
    '%s 不带 Origin 放行',
    (path) => {
      expect(passes(path)).toBe(true)
    },
  )

  it.each([
    '/api/auth/nickname',
    '/api/auth/nickname/sync/more',
    '/api/auth/nickname/sync//',
    '/x/api/auth/nickname/sync',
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
