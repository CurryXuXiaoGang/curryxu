// @vitest-environment node
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createFakeAuth, type FakeAuth } from './server.ts'

const HOME = 'https://curryxu.com'
const SECRETARY = 'https://mysecretary.curryxu.com'
const BLOG = 'https://blog.curryxu.com'
const ONLINE = {
  origins: { home: HOME, secretary: SECRETARY, blog: BLOG },
  cookieDomain: 'curryxu.com',
  secure: true,
}
const LOCAL = {
  origins: {
    home: 'http://localhost:5174',
    secretary: 'http://localhost:5173',
    blog: 'http://localhost:3001',
  },
  cookieDomain: null,
  secure: false,
}
const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const EMAIL = 'alice@example.com'
const PASSWORD = 'abc12345'
const TERMS = '2026-12-25'
const CLEARED = [
  'cx_access=; Domain=curryxu.com; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
  'cx_refresh=; Path=/api/auth; HttpOnly; Secure; SameSite=Strict; Max-Age=0',
]

let clock: number
let fake: FakeAuth
let server: Server

async function start(config: Omit<Parameters<typeof createFakeAuth>[0], 'now'>) {
  fake = createFakeAuth({ ...config, now: () => clock })
  server = createServer(fake.handle)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
}

async function stop() {
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
}

beforeEach(async () => {
  clock = Date.UTC(2026, 11, 25)
  await start(ONLINE)
})
afterEach(stop)

type Options = { origin?: string | null; cookie?: string; lang?: string; method?: string }

async function call(op: string, body?: object, options: Options = {}) {
  const { origin = HOME, cookie, lang, method = 'POST' } = options
  const response = await fetch(
    `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/${op}`,
    {
      method,
      headers: {
        ...(origin && { origin }),
        ...(cookie && { cookie }),
        ...(lang && { 'accept-language': lang }),
        ...(body && { 'content-type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    },
  )
  const text = await response.text()
  return {
    status: response.status,
    headers: response.headers,
    cookies: response.headers.getSetCookie(),
    body: text ? JSON.parse(text) : null,
  }
}

const get = (op: string, options: Options = {}) =>
  call(op, undefined, { origin: null, ...options, method: 'GET' })
const login = (password = PASSWORD, options?: Options) =>
  call('auth/login', { email: EMAIL, password }, options)
const sendCode = (email = EMAIL, purpose = 'register', options?: Options) =>
  call('auth/email/send-code', { email, purpose }, options)
const register = (code: string, extra: object = {}) =>
  call('auth/register', {
    email: EMAIL,
    code,
    password: PASSWORD,
    nickname: '小艾',
    termsVersion: TERMS,
    ...extra,
  })

/** 从 Set-Cookie 里取会话，拼成请求头 */
function sessionOf(response: { cookies: string[] }) {
  const cookie = response.cookies.find((c) => c.startsWith('cx_refresh='))
  if (!cookie) throw new Error('响应没有发 cx_refresh')
  return cookie.split(';')[0]
}

async function signedIn() {
  fake.seedUser({ email: EMAIL, password: PASSWORD, nickname: '小艾' })
  return sessionOf(await login())
}

const wrongCode = (code: string) => (code === '000000' ? '111111' : '000000')

describe('凭据不外泄：会话 Cookie（约定 §6）', () => {
  it('凭据不外泄：线上配置的两个 Cookie', async () => {
    fake.seedUser({ email: EMAIL, password: PASSWORD })
    const response = await login()
    expect(response.cookies.map((c) => c.replace(/=[^;]+/, '=<值>'))).toEqual([
      'cx_access=<值>; Domain=curryxu.com; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=900',
      'cx_refresh=<值>; Path=/api/auth; HttpOnly; Secure; SameSite=Strict; Max-Age=34560000',
    ])
  })

  it('凭据不外泄：本机配置的 Cookie 不带 Domain 和 Secure', async () => {
    await stop()
    await start(LOCAL)
    fake.seedUser({ email: EMAIL, password: PASSWORD })
    const response = await login(PASSWORD, { origin: LOCAL.origins.home })
    expect(response.cookies.map((c) => c.replace(/=[^;]+/, '=<值>'))).toEqual([
      'cx_access=<值>; Path=/; HttpOnly; SameSite=Lax; Max-Age=900',
      'cx_refresh=<值>; Path=/api/auth; HttpOnly; SameSite=Strict; Max-Age=34560000',
    ])
  })

  it('凭据不外泄：JSON 里没有令牌', async () => {
    await sendCode()
    const registered = await register(fake.codeFor(EMAIL, 'register'))
    expect(registered.status).toBe(201)
    expect(registered.body).toEqual({ status: 'active' })
    expect(registered.cookies).toHaveLength(2)
    expect((await login()).body).toEqual({ status: 'active' })
    const refreshed = await call('auth/refresh', undefined, { cookie: sessionOf(registered) })
    expect(refreshed.body).toEqual({ success: true })
  })

  it('续期与请求错误：状态码和提示文字与真实登录服务一样', async () => {
    fake.seedUser({ email: 'carol@example.com', password: 'abc12345', nickname: 'C' })
    const signedIn = await call('auth/login', { email: 'carol@example.com', password: 'abc12345' })
    expect((await call('auth/refresh', undefined, { cookie: sessionOf(signedIn) })).status).toBe(
      200,
    )

    fake.setTermsVersion('2099-01-01')
    const terms = await call('auth/refresh', undefined, { cookie: sessionOf(signedIn) })
    expect(terms.body.message).toBe('refresh token 已过期，请重新登录')

    const invalid = await call('auth/email/send-code', {
      email: 'carol@example.com',
      purpose: 'other',
    })
    expect(invalid.status).toBe(400)
    expect(invalid.body.message).toBe('请求格式不正确')
  })

  it('凭据不外泄：续期只重发 cx_access', async () => {
    const cookie = await signedIn()
    const { cookies } = await call('auth/refresh', undefined, { cookie })
    expect(cookies).toHaveLength(1)
    expect(cookies[0]).toMatch(/^cx_access=[^;]+; .*Max-Age=900$/)
  })
})

describe('重新确认新版协议（约定 §3、§9）', () => {
  it('重新确认新版协议：需要确认时登录只发 cx_refresh，并清掉旧的 cx_access', async () => {
    fake.seedUser({ email: EMAIL, password: PASSWORD })
    fake.setTermsVersion('2026-12-26')
    const response = await login()
    expect(response.body).toEqual({ status: 'terms_required' })
    expect(response.cookies).toHaveLength(2)
    expect(response.cookies[0]).toBe(CLEARED[0])
    expect(response.cookies[1]).toMatch(/^cx_refresh=[^;]+; .*Max-Age=34560000$/)
  })

  it('重新确认新版协议：同意前续期 401，清掉 cx_access 但保留会话，同意后续期成功', async () => {
    const cookie = await signedIn()
    fake.setTermsVersion('2026-12-26')
    const refused = await call('auth/refresh', undefined, { cookie })
    expect(refused.status).toBe(401)
    expect(refused.cookies).toEqual([CLEARED[0]])
    expect((await get('auth/session', { cookie })).body.status).toBe('terms_required')

    const agreed = await call('auth/terms/agree', { version: '2026-12-26' }, { cookie })
    expect(agreed.body).toEqual({ success: true })
    expect((await call('auth/refresh', undefined, { cookie })).body).toEqual({ success: true })
    expect((await get('auth/session', { cookie })).body.status).toBe('active')
  })

  it('重新确认新版协议：同意过期版本 400，没有会话 401', async () => {
    const cookie = await signedIn()
    fake.setTermsVersion('2026-12-26')
    expect((await call('auth/terms/agree', { version: TERMS }, { cookie })).status).toBe(400)
    expect((await get('auth/session', { cookie })).body.status).toBe('terms_required')
    expect((await call('auth/terms/agree', { version: '2026-12-26' })).status).toBe(401)
  })
})

describe('登录后的去向：来源校验与跨域（约定 §7）', () => {
  const ALL = [
    'auth/email/send-code',
    'auth/register',
    'auth/login',
    'auth/password/reset',
    'auth/terms/agree',
    'auth/nickname',
    'auth/language',
    'auth/refresh',
    'auth/logout',
    'auth/account/delete',
  ]
  const ALLOWED: Record<string, string[]> = {
    'auth/refresh': [HOME, SECRETARY, BLOG],
    'auth/logout': [HOME, SECRETARY, BLOG],
    'auth/account/delete': [HOME, SECRETARY],
  }

  it.each(ALL)('登录后的去向：%s 的来源名单', async (op) => {
    const accepted: string[] = []
    for (const origin of [HOME, SECRETARY, BLOG, 'https://evil.example', 'null']) {
      if ((await call(op, {}, { origin })).status !== 403) accepted.push(origin)
    }
    expect(accepted).toEqual(ALLOWED[op] ?? [HOME])
    expect((await call(op, {}, { origin: null })).status).toBe(403)
  })

  it.each(ALL)('登录后的去向：%s 的跨域预检', async (op) => {
    const passed: string[] = []
    for (const origin of [SECRETARY, BLOG, 'https://evil.example']) {
      const { status, headers } = await call(op, undefined, { origin, method: 'OPTIONS' })
      const allowed = headers.get('access-control-allow-origin')
      if (allowed === null) {
        expect(status).toBe(403)
        continue
      }
      passed.push(origin)
      expect(status).toBe(204)
      expect(allowed).toBe(origin)
      expect(headers.get('access-control-allow-credentials')).toBe('true')
      expect(headers.get('access-control-allow-headers')).toBe('Content-Type')
      expect(headers.get('access-control-allow-methods')).toBe('POST')
      expect(headers.get('vary')).toBe('Origin')
    }
    expect(passed).toEqual((ALLOWED[op] ?? []).filter((origin) => origin !== HOME))
  })

  it('登录后的去向：跨域续期的响应对方读得到，失败时也一样', async () => {
    const cookie = await signedIn()
    for (const options of [{ cookie }, {}]) {
      const { headers } = await call('auth/refresh', undefined, { ...options, origin: SECRETARY })
      expect(headers.get('access-control-allow-origin')).toBe(SECRETARY)
      expect(headers.get('access-control-allow-credentials')).toBe('true')
    }
    expect((await login()).headers.get('access-control-allow-origin')).toBeNull()
  })
})

describe('已登录时不再要求输密码：会话（约定 §5）', () => {
  it('已登录时不再要求输密码：没有会话是 anonymous', async () => {
    const none = await get('auth/session')
    expect(none.body).toEqual({ status: 'anonymous' })
    // 登录前发出的查询晚到时，不能把刚下发的 Cookie 清掉
    expect(none.cookies).toEqual([])
    const stale = await get('auth/session', { cookie: 'cx_refresh=nope' })
    expect(stale.body).toEqual({ status: 'anonymous' })
    expect(stale.cookies).toEqual(CLEARED)
  })

  it('已登录时不再要求输密码：返回用户资料，没有昵称时为 null', async () => {
    const cookie = await signedIn()
    expect((await get('auth/session', { cookie })).body).toEqual({
      status: 'active',
      user: {
        id: '10001',
        email: EMAIL,
        nickname: '小艾',
        createdAt: '2026-12-25T00:00:00.000Z',
        passwordUpdatedAt: null,
        termsVersion: TERMS,
        termsAgreedAt: '2026-12-25T00:00:00.000Z',
        nicknameRev: 0,
        language: null,
      },
      totpEnabled: false,
      mfa: false,
    })
    fake.seedUser({ email: 'bob@example.com', password: PASSWORD, nickname: null })
    const bob = await call('auth/login', { email: 'bob@example.com', password: PASSWORD })
    expect((await get('auth/session', { cookie: sessionOf(bob) })).body.user).toMatchObject({
      id: '10002',
      email: 'bob@example.com',
      nickname: null,
    })
  })

  it('已登录时不再要求输密码：查询状态不延长会话，续期才延长', async () => {
    const cookie = await signedIn()
    clock += 29 * DAY
    expect((await get('auth/session', { cookie })).body.status).toBe('active')
    clock += DAY
    expect((await get('auth/session', { cookie })).body.status).toBe('anonymous')

    const renewed = sessionOf(await login())
    clock += 29 * DAY
    expect((await call('auth/refresh', undefined, { cookie: renewed })).body.success).toBe(true)
    clock += 29 * DAY
    expect((await get('auth/session', { cookie: renewed })).body.status).toBe('active')
  })

  it('登录不来回跳：会话失效时续期 401 并清掉两个 Cookie', async () => {
    const refused = await call('auth/refresh', undefined, { cookie: 'cx_refresh=nope' })
    expect(refused.status).toBe(401)
    // 文字与真实登录服务一样
    expect(refused.body.message).toBe('refresh token 已过期，请重新登录')
    expect(refused.cookies).toEqual(CLEARED)
  })
})

describe('账号页与退出、注销账号需二次确认（约定 §3、§10）', () => {
  it('账号页与退出：退出后会话失效，重复退出也成功', async () => {
    const cookie = await signedIn()
    for (let i = 0; i < 2; i++) {
      const response = await call('auth/logout', undefined, { cookie })
      expect(response.body).toEqual({ success: true })
      expect(response.cookies).toEqual(CLEARED)
    }
    expect((await get('auth/session', { cookie })).body.status).toBe('anonymous')
  })

  it('注销账号需二次确认：成功时清掉两个 Cookie，账号不能再登录', async () => {
    const cookie = await signedIn()
    const other = sessionOf(await login())
    const response = await call('auth/account/delete', undefined, { cookie })
    expect(response.body).toEqual({ success: true })
    expect(response.cookies).toEqual(CLEARED)
    expect((await get('auth/session', { cookie: other })).body.status).toBe('anonymous')
    expect((await login()).status).toBe(401)
  })

  it('注销账号需二次确认：没同意新协议也能注销', async () => {
    const cookie = await signedIn()
    fake.setTermsVersion('2026-12-26')
    expect((await call('auth/account/delete', undefined, { cookie })).status).toBe(200)
  })

  it('注销账号需二次确认：会话无效 401', async () => {
    const response = await call('auth/account/delete', undefined, { cookie: 'cx_refresh=nope' })
    expect(response.status).toBe(401)
    expect(response.cookies).toEqual(CLEARED)
  })
})

describe('邮箱密码登录：锁定（约定 §11）', () => {
  it('邮箱密码登录：邮箱去首尾空格、不分大小写，密码原样比较', async () => {
    fake.seedUser({ email: EMAIL, password: PASSWORD })
    const body = { email: ' Alice@Example.com ', password: PASSWORD }
    expect((await call('auth/login', body)).status).toBe(200)
    expect((await login(`${PASSWORD} `)).status).toBe(401)
  })

  it('邮箱密码登录：连错 5 次锁 15 分钟', async () => {
    fake.seedUser({ email: EMAIL, password: PASSWORD })
    for (let i = 0; i < 5; i++) {
      const wrong = await login('wrong')
      expect(wrong.status).toBe(401)
      expect(wrong.body).toEqual({ statusCode: 401, message: '邮箱或密码错误' })
      expect(wrong.cookies).toEqual([])
    }
    const locked = await login()
    expect(locked.status).toBe(429)
    expect(locked.body.retryAfterSeconds).toBe(900)
    clock += 15 * MINUTE - 1
    expect((await login()).status).toBe(429)
    clock += 1
    expect((await login()).status).toBe(200)
  })

  it('邮箱密码登录：成功一次后重新计数', async () => {
    fake.seedUser({ email: EMAIL, password: PASSWORD })
    for (const password of ['x', 'x', 'x', 'x', PASSWORD, 'x']) await login(password)
    expect((await login()).status).toBe(200)
  })
})

describe('失败提示在操作处可见：按网络地址限流（约定 §11）', () => {
  it('失败提示在操作处可见：四个接口合计每分钟 10 次', async () => {
    const ops = ['auth/email/send-code', 'auth/register', 'auth/login', 'auth/password/reset']
    for (let i = 0; i < 10; i++) {
      expect((await call(ops[i % 4], {})).status).not.toBe(429)
    }
    clock += 20 * SECOND
    for (const op of ops) {
      const limited = await call(op, {})
      expect(limited.status).toBe(429)
      expect(limited.body).toEqual({
        statusCode: 429,
        message: '请求太频繁，请稍后再试',
        retryAfterSeconds: 40,
      })
    }
    expect((await get('auth/session')).status).toBe(200)
    expect((await call('auth/logout')).status).toBe(200)
    clock += 40 * SECOND
    expect((await call('auth/login', {})).status).toBe(401)
  })
})

describe('发送邮箱验证码（约定 §11）', () => {
  it('发送邮箱验证码：同邮箱同用途 60 秒一次，另一个用途不受影响', async () => {
    expect((await sendCode()).body).toEqual({ resendAfterSeconds: 60 })
    clock += 18 * SECOND
    const limited = await sendCode()
    expect(limited.status).toBe(429)
    expect(limited.body.message).toBe('发送太频繁，请 42 秒后再试')
    expect(limited.body.retryAfterSeconds).toBe(42)
    expect((await sendCode(EMAIL, 'reset_password')).status).toBe(200)
    expect((await sendCode('bob@example.com')).status).toBe(200)
    clock += 42 * SECOND
    expect((await sendCode()).status).toBe(200)
  })

  it('发送邮箱验证码：同邮箱同用途每小时 5 次，另一个用途不受影响', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await sendCode()).status).toBe(200)
      clock += MINUTE
    }
    const limited = await sendCode()
    expect(limited.status).toBe(429)
    expect(limited.body.retryAfterSeconds).toBe(55 * 60)
    expect((await sendCode(EMAIL, 'reset_password')).status).toBe(200)
    clock += 55 * MINUTE
    expect((await sendCode()).status).toBe(200)
  })

  it('发送邮箱验证码：注册页邮箱已注册', async () => {
    fake.seedUser({ email: EMAIL, password: PASSWORD })
    const taken = await sendCode()
    expect(taken.status).toBe(409)
    expect(taken.body).toEqual({ statusCode: 409, message: '该邮箱已注册' })
  })

  it('发送邮箱验证码：重置密码不透露邮箱是否注册，也不给未注册邮箱发信', async () => {
    fake.seedUser({ email: EMAIL, password: PASSWORD })
    const known = await sendCode(EMAIL, 'reset_password')
    const unknown = await sendCode('nobody@example.com', 'reset_password')
    expect([unknown.status, unknown.body]).toEqual([known.status, known.body])
    expect(fake.codeFor(EMAIL, 'reset_password')).toMatch(/^\d{6}$/)
    expect(() => fake.codeFor('nobody@example.com', 'reset_password')).toThrow()
  })

  it('发送邮箱验证码：全站 24 小时第 201 封 503，不区分邮箱是否注册', async () => {
    fake.seedUser({ email: EMAIL, password: PASSWORD })
    for (let i = 0; i < 200; i++) {
      if (i % 10 === 0) clock += MINUTE
      expect((await sendCode(`user${i}@example.com`)).status).toBe(200)
    }
    clock += MINUTE
    for (const [email, purpose] of [
      ['new@example.com', 'register'],
      [EMAIL, 'register'],
      [EMAIL, 'reset_password'],
      ['nobody@example.com', 'reset_password'],
    ]) {
      const full = await sendCode(email, purpose)
      expect(full.status).toBe(503)
      expect(full.body).toEqual({ statusCode: 503, message: '邮件发送失败，请稍后重试' })
    }
    clock += DAY
    expect((await sendCode('new@example.com')).status).toBe(200)
  })

  it('发送邮箱验证码：邮箱或用途不合格 400', async () => {
    expect((await sendCode('alice@')).status).toBe(400)
    expect((await sendCode(EMAIL, 'other')).status).toBe(400)
  })
})

describe('邮箱验证码注册（约定 §9、§11）', () => {
  it('邮箱验证码注册：验证码 10 分钟有效', async () => {
    await sendCode()
    clock += 10 * MINUTE
    const expired = await register(fake.codeFor(EMAIL, 'register'))
    expect(expired.status).toBe(400)
    expect(expired.body.message).toBe('验证码错误或已过期')

    await sendCode()
    clock += 10 * MINUTE - 1
    expect((await register(fake.codeFor(EMAIL, 'register'))).status).toBe(201)
  })

  it('邮箱验证码注册：验证码最多试 5 次', async () => {
    await sendCode()
    const code = fake.codeFor(EMAIL, 'register')
    for (let i = 0; i < 5; i++) expect((await register(wrongCode(code))).status).toBe(400)
    expect((await register(code)).status).toBe(400)
  })

  it('邮箱验证码注册：第 5 次输对仍然有效', async () => {
    await sendCode()
    const code = fake.codeFor(EMAIL, 'register')
    for (let i = 0; i < 4; i++) await register(wrongCode(code))
    expect((await register(code)).status).toBe(201)
  })

  it('邮箱验证码注册：发了新验证码，旧的就失效', async () => {
    await sendCode()
    const old = fake.codeFor(EMAIL, 'register')
    let latest = old
    // 新验证码有百万分之一的机会和旧的相同，再发一次
    while (latest === old) {
      clock += MINUTE
      await sendCode()
      latest = fake.codeFor(EMAIL, 'register')
    }
    expect((await register(old)).status).toBe(400)
    expect((await register(latest)).status).toBe(201)
  })

  it('邮箱验证码注册：注册的验证码不能用来重置密码', async () => {
    await sendCode()
    fake.seedUser({ email: EMAIL, password: PASSWORD })
    const body = { email: EMAIL, code: fake.codeFor(EMAIL, 'register'), newPassword: PASSWORD }
    expect((await call('auth/password/reset', body)).status).toBe(400)
  })

  it('邮箱验证码注册：协议版本过期 400，换成新版本后同一个验证码可用', async () => {
    await sendCode()
    const code = fake.codeFor(EMAIL, 'register')
    fake.setTermsVersion('2026-12-26')
    expect((await register(code)).status).toBe(400)
    expect((await register(code, { termsVersion: undefined })).status).toBe(400)
    expect((await register(code, { termsVersion: '2026-12-26' })).status).toBe(201)
  })

  it.each([
    [{ password: 'abc1234' }, '密码至少需要 8 位'],
    [{ password: `a1${'x'.repeat(63)}` }, '密码最多 64 位'],
    [{ password: 'abcdefgh' }, '密码需要同时包含字母和数字'],
    [{ nickname: '  ' }, '名字需要 1 到 20 个字符，不能包含换行'],
    [{ nickname: '名'.repeat(21) }, '名字需要 1 到 20 个字符，不能包含换行'],
    [{ nickname: '小\n艾' }, '名字需要 1 到 20 个字符，不能包含换行'],
  ])('邮箱验证码注册：不合格的输入 %o', async (extra, message) => {
    await sendCode()
    const response = await register(fake.codeFor(EMAIL, 'register'), extra)
    expect(response.status).toBe(400)
    expect(response.body).toEqual({ statusCode: 400, message })
  })

  it('邮箱验证码注册：昵称去首尾空格，20 个表情合格', async () => {
    await sendCode()
    const nickname = ` ${'😀'.repeat(20)} `
    const response = await register(fake.codeFor(EMAIL, 'register'), { nickname })
    expect(response.status).toBe(201)
    const session = await get('auth/session', { cookie: sessionOf(response) })
    expect(session.body.user.nickname).toBe('😀'.repeat(20))
  })
})

describe('用验证码重置密码（约定 §3、§5）', () => {
  it('用验证码重置密码：不自动登录，该账号的会话全部失效', async () => {
    const first = await signedIn()
    const second = sessionOf(await login())
    fake.seedUser({ email: 'bob@example.com', password: PASSWORD })
    const bob = sessionOf(
      await call('auth/login', { email: 'bob@example.com', password: PASSWORD }),
    )

    await sendCode(EMAIL, 'reset_password')
    const response = await call('auth/password/reset', {
      email: EMAIL,
      code: fake.codeFor(EMAIL, 'reset_password'),
      newPassword: 'xyz98765',
    })
    expect(response.body).toEqual({ success: true })
    expect(response.cookies).toEqual([])
    for (const cookie of [first, second]) {
      expect((await call('auth/refresh', undefined, { cookie })).status).toBe(401)
    }
    expect((await call('auth/refresh', undefined, { cookie: bob })).body.success).toBe(true)
    expect((await login()).status).toBe(401)
    expect((await login('xyz98765')).status).toBe(200)
  })

  it('用验证码重置密码：解除锁定，验证码只能用一次', async () => {
    fake.seedUser({ email: EMAIL, password: PASSWORD })
    for (let i = 0; i < 5; i++) await login('wrong')
    await sendCode(EMAIL, 'reset_password')
    const code = fake.codeFor(EMAIL, 'reset_password')
    const body = { email: EMAIL, code, newPassword: 'xyz98765' }
    expect((await call('auth/password/reset', body)).status).toBe(200)
    expect((await call('auth/password/reset', body)).status).toBe(400)
    expect((await login('xyz98765')).status).toBe(200)
  })
})

describe('页面语言跟随访客选择：认证服务的提示（约定 §9、§11）', () => {
  it.each([
    ['en-US,en;q=0.9', 'Incorrect email or password'],
    ['zh-CN', '邮箱或密码错误'],
    [undefined, '邮箱或密码错误'],
    ['fr', '邮箱或密码错误'],
  ])('页面语言跟随访客选择：Accept-Language 为 %s', async (lang, message) => {
    expect((await login('wrong', { lang })).body.message).toBe(message)
  })

  it('协议页面安全展示：按语言返回正文，版本共用一个', async () => {
    const zh = await get('legal/terms', { lang: 'zh-CN' })
    const en = await get('legal/terms', { lang: 'en' })
    expect([zh.body.language, en.body.language]).toEqual(['zh', 'en'])
    expect([zh.body.version, en.body.version]).toEqual([TERMS, TERMS])
    expect(zh.body.html).not.toBe(en.body.html)
    expect((await get('legal/version')).body).toEqual({
      termsVersion: TERMS,
      privacyVersion: TERMS,
    })
  })

  it('协议页面安全展示：可以换成测试给的正文', async () => {
    fake.setLegalHtml('privacy', '<p>隐私</p>')
    expect((await get('legal/privacy')).body.html).toBe('<p>隐私</p>')
    expect((await get('legal/terms')).body.html).not.toBe('<p>隐私</p>')
  })
})

describe('失败提示在操作处可见：测试用的故障与记录', () => {
  it('失败提示在操作处可见：故障默认只出现一次', async () => {
    fake.fault('legal/privacy', { status: 500 })
    expect((await get('legal/privacy')).status).toBe(500)
    expect((await get('legal/privacy')).status).toBe(200)
    fake.fault('auth/session', { status: 500 }, 2)
    const statuses = []
    for (let i = 0; i < 3; i++) statuses.push((await get('auth/session')).status)
    expect(statuses).toEqual([500, 500, 200])
  })

  it('失败提示在操作处可见：故障的提示照传，429 带等待秒数', async () => {
    fake.fault('auth/login', { status: 429, message: '请求太频繁，请稍后再试' })
    expect((await login()).body).toEqual({
      statusCode: 429,
      message: '请求太频繁，请稍后再试',
      retryAfterSeconds: 60,
    })
  })

  it('失败提示在操作处可见：只给延迟时，等完照常处理', async () => {
    fake.seedUser({ email: EMAIL, password: PASSWORD })
    fake.fault('auth/login', { status: 200, delayMs: 50 })
    const started = performance.now()
    expect((await login()).body).toEqual({ status: 'active' })
    expect(performance.now() - started).toBeGreaterThanOrEqual(45)
  })

  it('晚到的续期不盖过退出：扣住答复时照常先处理完，后面的退出先答复', async () => {
    const cookie = await signedIn()
    fake.fault('auth/refresh', { status: 200, holdMs: 500 })
    const answered: string[] = []
    const renewal = call('auth/refresh', undefined, { cookie }).finally(() => {
      answered.push('refresh')
    })
    await expect.poll(() => fake.requests.map(({ op }) => op)).toContain('auth/refresh')
    await call('auth/logout', undefined, { cookie })
    answered.push('logout')

    // 200 说明续期在退出之前处理完：退出之后才处理会是 401
    const renewed = await renewal
    expect(renewed.status).toBe(200)
    expect(renewed.cookies).toEqual([expect.stringMatching(/^cx_access=[\w-]+;/)])
    expect(answered).toEqual(['logout', 'refresh'])
  })

  it('失败提示在操作处可见：记录请求，被拒绝的也记', async () => {
    await call('auth/login', { email: EMAIL, password: 'x' }, { origin: BLOG, lang: 'en' })
    await get('auth/session')
    expect(fake.requests.map(({ op, body }) => ({ op, body }))).toEqual([
      { op: 'auth/login', body: { email: EMAIL, password: 'x' } },
      { op: 'auth/session', body: null },
    ])
    expect(fake.requests[0].headers).toMatchObject({ origin: BLOG, 'accept-language': 'en' })
  })

  it('失败提示在操作处可见：reset 之后回到初始状态', async () => {
    const { requests } = fake
    const cookie = await signedIn()
    await sendCode('new@example.com')
    fake.setTermsVersion('2026-12-26')
    fake.setLegalHtml('terms', 'x')
    fake.fault('legal/version', { status: 500 }, 9)
    fake.reset()
    expect(requests).toEqual([])
    expect((await get('auth/session', { cookie })).body.status).toBe('anonymous')
    expect((await sendCode('new@example.com')).status).toBe(200)
    expect((await get('legal/version')).body.termsVersion).toBe(TERMS)
    expect((await get('legal/terms')).body.html).not.toBe('x')
  })

  it('失败提示在操作处可见：本站不用的接口不提供', async () => {
    for (const op of ['auth/jwks.json', 'legal/agree', 'auth/nope']) {
      expect((await get(op)).status).toBe(404)
    }
    expect((await get('auth/login')).status).toBe(404)
  })
})

describe('提示文字与真实登录服务一样', () => {
  it.each([
    ['zh-CN', '没有权限', '请先阅读并同意最新版用户协议'],
    ['en-US', 'Not allowed', 'Please read and agree to the latest Terms of Service.'],
  ])('%s：来源不允许、协议版本过期', async (language, forbidden, outdated) => {
    const lang = language
    const refused = await call('auth/login', {}, { origin: null, lang })
    expect(refused.body.message).toBe(forbidden)

    const stale = await call(
      'auth/register',
      { email: 'dan@example.com', password: 'abc12345', nickname: 'D', termsVersion: '2000-01-01' },
      { lang },
    )
    expect(stale.status).toBe(400)
    expect(stale.body.message).toBe(outdated)
  })
})

const CODE = '246810'
const loginWith = (code?: string, password = PASSWORD) =>
  call('auth/login', { email: EMAIL, password, code })
const post = (op: string, cookie: string, body: object) => call(`auth/totp/${op}`, body, { cookie })
const statusOf = async (cookie: string) => (await get('auth/totp', { cookie })).body
const sessionBody = async (cookie: string) => (await get('auth/session', { cookie })).body

/** 登录并开启两步验证，返回会话和恢复码 */
async function enabled() {
  const cookie = await signedIn()
  await post('setup', cookie, { password: PASSWORD })
  const { body } = await post('enable', cookie, { code: CODE })
  return { cookie, recoveryCodes: body.recoveryCodes as string[] }
}

describe('登录时输入验证码：假服务（约定 §3.1）', () => {
  it('两步登录：缺验证码或填错 401 带 mfaRequired，填对后会话记为通过', async () => {
    await enabled()
    expect((await loginWith()).body).toEqual({
      statusCode: 401,
      message: '请输入两步验证码',
      mfaRequired: true,
    })
    const wrong = await loginWith('000000')
    expect([wrong.status, wrong.body.mfaRequired, wrong.body.message]).toEqual([
      401,
      true,
      '验证码错误或已用过',
    ])
    expect((await loginWith(CODE, 'wrong-111')).body).not.toHaveProperty('mfaRequired')
    const done = await loginWith('246 810')
    expect(done.status).toBe(200)
    expect(await sessionBody(sessionOf(done))).toMatchObject({ totpEnabled: true, mfa: true })
  })

  it('两步登录：未开启的账号忽略 code', async () => {
    const cookie = await signedIn()
    expect((await loginWith('000000')).status).toBe(200)
    expect(await sessionBody(cookie)).toMatchObject({ totpEnabled: false, mfa: false })
  })

  it('两步登录：恢复码只能用一次，不分大小写、连字符可省', async () => {
    const { recoveryCodes } = await enabled()
    const code = recoveryCodes[0].replace('-', '').toUpperCase()
    expect((await loginWith(code)).status).toBe(200)
    expect((await loginWith(recoveryCodes[0])).status).toBe(401)
  })

  it('验证码错误：24 小时内错满 10 次后 429，不带 mfaRequired', async () => {
    await enabled()
    for (let i = 0; i < 10; i++) {
      // 按 IP 限流每分钟 10 次，5 次锁定 15 分钟
      clock += 16 * MINUTE
      expect((await loginWith('000000')).status).toBe(401)
    }
    clock += 16 * MINUTE
    const limited = await loginWith(CODE)
    expect(limited.status).toBe(429)
    expect(limited.body.message).toBe('验证码错误次数过多，请 24 小时后再试，或重置密码')
    expect(limited.body.retryAfterSeconds).toBeGreaterThan(0)
    expect(limited.body).not.toHaveProperty('mfaRequired')
    clock += DAY
    expect((await loginWith(CODE)).status).toBe(200)
  })
})

describe('账号页开启两步验证：假服务（约定 §3.1）', () => {
  it('开启：取密钥、确认后返回 10 个恢复码，当前会话记为通过', async () => {
    const cookie = await signedIn()
    expect(await statusOf(cookie)).toEqual({ enabled: false, recoveryCodesLeft: 0 })
    const setup = await post('setup', cookie, { password: PASSWORD })
    expect(setup.body.secret).toMatch(/^[A-Z2-7]{32}$/)
    expect(setup.body.otpauthUri).toContain(`secret=${setup.body.secret}`)
    const { body } = await post('enable', cookie, { code: CODE })
    expect(body.recoveryCodes).toHaveLength(10)
    expect(body.recoveryCodes[0]).toMatch(/^[a-z2-7]{5}-[a-z2-7]{5}$/)
    expect(await statusOf(cookie)).toEqual({ enabled: true, recoveryCodesLeft: 10 })
    expect(await sessionBody(cookie)).toMatchObject({ totpEnabled: true, mfa: true })
  })

  it('密码错误与刷新：密码或验证码错 400，设置过期 400，已开启 409', async () => {
    const cookie = await signedIn()
    const wrong = await post('setup', cookie, { password: 'wrong-111' })
    expect([wrong.status, wrong.body.message]).toEqual([400, '密码错误'])
    await post('setup', cookie, { password: PASSWORD })
    expect((await post('enable', cookie, { code: '000000' })).status).toBe(400)
    clock += 10 * MINUTE
    const expired = await post('enable', cookie, { code: CODE })
    expect([expired.status, expired.body.message]).toEqual([400, '设置已过期，请重新开始'])
    await post('setup', cookie, { password: PASSWORD })
    await post('enable', cookie, { code: CODE })
    expect((await post('setup', cookie, { password: PASSWORD })).status).toBe(409)
    expect((await post('enable', cookie, { code: CODE })).status).toBe(409)
  })

  it('未登录：没有会话一律 401，Origin 不对 403', async () => {
    expect((await get('auth/totp')).status).toBe(401)
    for (const op of ['setup', 'enable', 'disable', 'recovery-codes']) {
      expect((await call(`auth/totp/${op}`, {})).status).toBe(401)
      expect((await call(`auth/totp/${op}`, {}, { origin: BLOG })).status).toBe(403)
    }
  })

  it('开启：连错 5 次锁定账号，429 带等待秒数', async () => {
    const cookie = await signedIn()
    for (let i = 0; i < 5; i++) await post('setup', cookie, { password: 'wrong-111' })
    const locked = await post('setup', cookie, { password: PASSWORD })
    expect([locked.status, locked.body.retryAfterSeconds]).toEqual([429, 900])
  })
})

describe('账号页关闭两步验证与换恢复码：假服务（约定 §3.1）', () => {
  it('关闭：恢复码可用来关闭，之后会话不再算通过', async () => {
    const { cookie, recoveryCodes } = await enabled()
    const off = await post('disable', cookie, { password: PASSWORD, code: recoveryCodes[1] })
    expect(off.body).toEqual({ success: true })
    expect(await statusOf(cookie)).toEqual({ enabled: false, recoveryCodesLeft: 0 })
    expect(await sessionBody(cookie)).toMatchObject({ totpEnabled: false, mfa: false })
    expect((await post('disable', cookie, { password: PASSWORD, code: CODE })).status).toBe(409)
  })

  it('快用完：换恢复码只认验证码，旧的全部作废', async () => {
    const { cookie, recoveryCodes } = await enabled()
    await loginWith(recoveryCodes[0])
    expect(await statusOf(cookie)).toEqual({ enabled: true, recoveryCodesLeft: 9 })
    const refused = await post('recovery-codes', cookie, {
      password: PASSWORD,
      code: recoveryCodes[1],
    })
    expect(refused.status).toBe(400)
    const next = await post('recovery-codes', cookie, { password: PASSWORD, code: CODE })
    expect(next.body.recoveryCodes).toHaveLength(10)
    expect((await loginWith(recoveryCodes[1])).status).toBe(401)
  })
})

describe('假服务与登录服务一致', () => {
  it('关闭：验证码错误次数随两步验证一起清掉', async () => {
    const { cookie } = await enabled()
    for (let i = 0; i < 9; i++) {
      // 避开按 IP 限流和账号锁定
      clock += 16 * MINUTE
      await loginWith('000000')
    }
    clock += 16 * MINUTE
    await post('disable', cookie, { password: PASSWORD, code: CODE })
    await post('setup', cookie, { password: PASSWORD })
    await post('enable', cookie, { code: CODE })
    expect((await loginWith('000000')).status).toBe(401)
    // 这是连续第 5 次输错，过了账号锁定再试
    clock += 16 * MINUTE
    expect((await loginWith(CODE)).status).toBe(200)
  })

  it('两步登录：code 超过 32 个字符先于密码核对返回 400，不计失败', async () => {
    await signedIn()
    for (let i = 0; i < 5; i++) {
      expect((await loginWith('1'.repeat(33), 'wrong-111')).status).toBe(400)
    }
    expect((await loginWith()).status).toBe(200)
  })
})

describe('账号页缺少数据时的显示：假服务给会话里的账号资料（约定 §3.2）', () => {
  const userOf = async (cookie: string) => (await get('auth/session', { cookie })).body.user

  it('账号页的登录和安全：注册、重置密码、同意协议时记时间', async () => {
    await sendCode()
    const registered = sessionOf(await register(fake.codeFor(EMAIL, 'register')))
    expect(await userOf(registered)).toMatchObject({
      createdAt: '2026-12-25T00:00:00.000Z',
      passwordUpdatedAt: null,
      termsVersion: TERMS,
      termsAgreedAt: '2026-12-25T00:00:00.000Z',
      nicknameRev: 0,
    })

    clock += DAY
    await sendCode(EMAIL, 'reset_password')
    await call('auth/password/reset', {
      email: EMAIL,
      code: fake.codeFor(EMAIL, 'reset_password'),
      newPassword: 'xyz98765',
    })
    const cookie = sessionOf(await login('xyz98765'))
    fake.setTermsVersion('2026-12-26')
    clock += DAY
    await call('auth/terms/agree', { version: '2026-12-26' }, { cookie })
    expect(await userOf(cookie)).toMatchObject({
      createdAt: '2026-12-25T00:00:00.000Z',
      passwordUpdatedAt: '2026-12-26T00:00:00.000Z',
      termsVersion: '2026-12-26',
      termsAgreedAt: '2026-12-27T00:00:00.000Z',
    })
  })

  it('账号页的登录和安全：测试可以给定注册和改密时间', async () => {
    const times = {
      createdAt: '2026-01-02T03:04:05.000Z',
      passwordUpdatedAt: '2026-02-03T04:05:06.000Z',
    }
    fake.seedUser({ email: EMAIL, password: PASSWORD, ...times })
    expect(await userOf(sessionOf(await login()))).toMatchObject(times)
  })
})

describe('账号页修改昵称：假服务（约定 §3.2）', () => {
  const rename = (nickname: unknown, options?: Options) =>
    call('auth/nickname', { nickname }, options)

  it('账号页修改昵称 / 保存成功：去首尾空白，次数加 1，同名也加，不发 Cookie', async () => {
    const cookie = await signedIn()
    const first = await rename('  阿明 ', { cookie })
    expect([first.status, first.body, first.cookies]).toEqual([
      200,
      { nickname: '阿明', nicknameRev: 1 },
      [],
    ])
    expect((await rename('阿明', { cookie })).body.nicknameRev).toBe(2)
    expect((await get('auth/session', { cookie })).body.user).toMatchObject({
      nickname: '阿明',
      nicknameRev: 2,
    })
  })

  it('账号页修改昵称 / 不合格或取消：不合规则 400，原昵称不变', async () => {
    const cookie = await signedIn()
    for (const nickname of ['  ', '名'.repeat(21), '小\n艾', 7, undefined]) {
      const response = await rename(nickname, { cookie })
      expect([response.status, response.body.message]).toEqual([
        400,
        '名字需要 1 到 20 个字符，不能包含换行',
      ])
    }
    expect((await get('auth/session', { cookie })).body.user.nickname).toBe('小艾')
  })

  it('账号页修改昵称 / 会话已失效：没有会话 401 并清掉两个 Cookie', async () => {
    const response = await rename('阿明', { cookie: 'cx_refresh=nope' })
    expect(response.status).toBe(401)
    expect(response.cookies).toEqual(CLEARED)
  })

  it('账号页修改昵称：来源不对 403，没同意当前协议 403（先于昵称规则）', async () => {
    const cookie = await signedIn()
    expect((await rename('阿明', { cookie, origin: BLOG })).status).toBe(403)
    fake.setTermsVersion('2026-12-26')
    const refused = await rename('', { cookie })
    expect([refused.status, refused.body.message, refused.cookies]).toEqual([
      403,
      '请先阅读并同意最新版用户协议',
      [],
    ])
  })

  it('账号页修改昵称：请求体不是合法 JSON 时先于会话返回 400', async () => {
    const { port } = server.address() as AddressInfo
    const response = await fetch(`http://127.0.0.1:${port}/api/auth/nickname`, {
      method: 'POST',
      headers: { origin: HOME, 'content-type': 'application/json' },
      body: '{',
    })
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ message: '请求格式不正确' })
  })
})

describe('登录后的语言跟着账号走：假服务（约定 §3.2）', () => {
  const save = (language: unknown, options?: Options) =>
    call('auth/language', { language }, options)
  const languageOf = async (cookie: string) =>
    (await get('auth/session', { cookie })).body.user.language

  it('换设备：保存后另一个会话查到，不发 Cookie', async () => {
    const cookie = await signedIn()
    const saved = await save('en', { cookie })
    expect([saved.status, saved.body, saved.cookies]).toEqual([200, { language: 'en' }, []])
    expect(await languageOf(sessionOf(await login()))).toBe('en')
    await save('zh', { cookie })
    expect(await languageOf(cookie)).toBe('zh')
  })

  it('换设备：测试可以给定账号语言', async () => {
    fake.seedUser({ email: EMAIL, password: PASSWORD, language: 'en' })
    expect(await languageOf(sessionOf(await login()))).toBe('en')
  })

  it('切换不等待也不报错：不认识的语言 400，原来的不变', async () => {
    const cookie = await signedIn()
    for (const language of ['fr', '', 7, undefined]) {
      const response = await save(language, { cookie })
      expect([response.status, response.body.message]).toEqual([400, '请求格式不正确'])
    }
    expect(await languageOf(cookie)).toBeNull()
  })

  it('切换不等待也不报错：没有会话 401 并清掉两个 Cookie', async () => {
    const response = await save('en', { cookie: 'cx_refresh=nope' })
    expect([response.status, response.cookies]).toEqual([401, CLEARED])
  })

  it('没同意新协议时点的：来源不对 403，没同意当前协议 403（先于语言校验）', async () => {
    const cookie = await signedIn()
    expect((await save('en', { cookie, origin: BLOG })).status).toBe(403)
    fake.setTermsVersion('2026-12-26')
    const refused = await save('fr', { cookie })
    expect([refused.status, refused.body.message, refused.cookies]).toEqual([
      403,
      '请先阅读并同意最新版用户协议',
      [],
    ])
  })

  it('切换不等待也不报错：请求体不是合法 JSON 时先于会话返回 400', async () => {
    const { port } = server.address() as AddressInfo
    const response = await fetch(`http://127.0.0.1:${port}/api/auth/language`, {
      method: 'POST',
      headers: { origin: HOME, 'content-type': 'application/json' },
      body: '{',
    })
    expect(response.status).toBe(400)
  })
})
