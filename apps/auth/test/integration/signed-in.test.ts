import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { hashPassword } from '../../src/auth/password.util'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { captureOutput } from '../capture-output'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const BOB = 'bob@example.com'
const PASSWORD = 'Passw0rd1'
const SITE = 'http://localhost:5174'
const SECRETARY = 'http://localhost:5173'
const BLOG = 'http://localhost:3001'
const EVIL = 'https://evil.example'
const OLD_TERMS = '2026-01-01'
const ANONYMOUS = { signedIn: false, language: null }
const DAY_MS = 24 * 3600_000

let testApp: TestApp
let passwordHash: string

beforeAll(async () => {
  testApp = await startTestApp()
  passwordHash = await hashPassword(PASSWORD)
})
afterAll(async () => {
  await testApp?.close()
})
beforeEach(async () => {
  await testApp.dataSource.query('TRUNCATE users CASCADE')
})
afterEach(() => {
  vi.restoreAllMocks()
})

async function insertUser({
  email = EMAIL,
  language = null as 'zh' | 'en' | null,
  terms = LEGAL_VERSION,
} = {}): Promise<void> {
  await testApp.dataSource.query(
    `INSERT INTO users (email, password_hash, nickname, language, terms_version)
     VALUES ($1, $2, '小艾', $3, $4)`,
    [email, passwordHash, language, terms],
  )
}

async function newToken(email = EMAIL): Promise<string> {
  const res = await testApp.http
    .post('/api/auth/login')
    .set('X-Client', 'app')
    .send({ email, password: PASSWORD })
    .expect(200)
  return (res.body as { refreshToken: string }).refreshToken
}

function query(token?: string) {
  const req = testApp.http.get('/api/auth/signed-in')
  if (token !== undefined) req.set('Cookie', `cx_refresh=${token}`)
  return req
}

function sessions() {
  return testApp.dataSource.query<{ expires_at: Date; updated_at: Date }[]>(
    'SELECT expires_at, updated_at FROM auth_sessions ORDER BY id',
  )
}

describe('查询是否已登录和账号语言', () => {
  it('查询是否已登录和账号语言：已登录与要同意协议', async () => {
    await insertUser({ language: 'en' })
    await insertUser({ email: BOB, terms: OLD_TERMS })

    const alice = await query(await newToken()).expect(200)
    const bob = await query(await newToken(BOB)).expect(200)

    expect(alice.body).toStrictEqual({ signedIn: true, language: 'en' })
    expect(bob.body).toStrictEqual({ signedIn: true, language: null })
  })

  it('查询是否已登录和账号语言：没有会话或会话失效（没有 Cookie、乱码）', async () => {
    const missing = await query().expect(200)
    const garbled = await query('%E0%A4%A').expect(200)

    expect(missing.body).toStrictEqual(ANONYMOUS)
    expect(garbled.body).toStrictEqual(ANONYMOUS)
  })

  it('查询是否已登录和账号语言：没有会话或会话失效（会话已过期）', async () => {
    await insertUser({ language: 'en' })
    const token = await newToken()
    testApp.clock.advance(31 * DAY_MS)

    const res = await query(token).expect(200)

    expect(res.body).toStrictEqual(ANONYMOUS)
  })

  it('查询是否已登录和账号语言：没有会话或会话失效（账号已封禁）', async () => {
    await insertUser({ language: 'en' })
    const token = await newToken()
    await testApp.dataSource.query('UPDATE users SET status = 3')

    const res = await query(token).expect(200)

    expect(res.body).toStrictEqual(ANONYMOUS)
  })

  it('查询是否已登录和账号语言：没有会话或会话失效（App 请求带有效 Cookie）', async () => {
    await insertUser({ language: 'en' })

    const res = await query(await newToken())
      .set('X-Client', 'app')
      .expect(200)

    expect(res.body).toStrictEqual(ANONYMOUS)
  })
})

describe('登录状态查询不留下作用', () => {
  it.each([
    ['有效', (token: string) => token],
    ['查不到', () => 'forged'],
    ['乱码', () => '%E0%A4%A'],
  ])('登录状态查询不留下作用：不写 Cookie、不记日志（%s）', async (_name, cookie) => {
    await insertUser({ language: 'en' })
    const token = await newToken()
    const before = await sessions()
    testApp.clock.advance(DAY_MS)
    const output = captureOutput()

    const res = await query(cookie(token)).expect(200)

    const logs = output.lines()
    vi.restoreAllMocks()
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(res.headers['cache-control']).toBe('no-store')
    expect(logs).toEqual([])
    expect(await sessions()).toEqual(before)
  })

  it('登录状态查询不留下作用：失效的 Cookie 保留', async () => {
    await insertUser({ language: 'en' })
    const token = await newToken()
    testApp.clock.advance(31 * DAY_MS)
    const before = await sessions()
    const output = captureOutput()

    const res = await query(token).expect(200)

    const logs = output.lines()
    vi.restoreAllMocks()
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(res.headers['cache-control']).toBe('no-store')
    expect(logs).toEqual([])
    expect(await sessions()).toEqual(before)
  })

  it('登录状态查询不留下作用：查询不续命', async () => {
    await insertUser()
    const token = await newToken()
    testApp.clock.advance(29 * DAY_MS)

    const res = await query(token).expect(200)
    testApp.clock.advance(2 * DAY_MS)

    expect(res.body).toStrictEqual({ signedIn: true, language: null })
    await testApp.http.post('/api/auth/refresh').set('Cookie', `cx_refresh=${token}`).expect(401)
  })
})

describe('跨域访问只开放给列明的接口', () => {
  it.each([
    ['/api/auth/language', 'POST'],
    ['/api/auth/signed-in', 'GET'],
  ])('跨域访问只开放给列明的接口：博客的两个语言相关接口（%s）', async (path, method) => {
    const res = await testApp.http.options(path).set('Origin', BLOG).expect(204)

    expect(res.headers['access-control-allow-origin']).toBe(BLOG)
    expect(res.headers['access-control-allow-credentials']).toBe('true')
    expect(res.headers['access-control-allow-headers']).toBe('Content-Type')
    expect(res.headers['access-control-allow-methods']).toBe(method)
  })

  it('跨域访问只开放给列明的接口：博客读得到登录状态', async () => {
    await insertUser({ language: 'zh' })

    const res = await query(await newToken())
      .set('Origin', BLOG)
      .expect(200)

    expect(res.headers['access-control-allow-origin']).toBe(BLOG)
    expect(res.headers['access-control-allow-credentials']).toBe('true')
    expect(res.body).toStrictEqual({ signedIn: true, language: 'zh' })
  })

  // SITE 是本测试配置的主页地址，另一个是线上的写法
  it.each([SECRETARY, SITE, 'https://curryxu.com', EVIL])(
    '跨域访问只开放给列明的接口：秘书地址读不到登录状态（%s）',
    async (origin) => {
      await insertUser({ language: 'en' })

      const res = await query(await newToken())
        .set('Origin', origin)
        .expect(200)

      expect(res.headers['access-control-allow-origin']).toBeUndefined()
    },
  )
})
