import { createPublicKey, randomBytes, scryptSync, verify } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { AuthService } from '../../src/auth/auth.service'
import { hashPassword } from '../../src/auth/password.util'
import { UserRepository } from '../../src/auth/user.repository'
import { SessionService } from '../../src/sessions/session.service'
import type { Jwk } from '../../src/tokens/keys'
import { captureOutput } from '../capture-output'
import { arrivalsOf, hold, releaseHolds } from './gate'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const PASSWORD = 'Passw0rd1'
const WRONG_PASSWORD = 'wrong-Pass1'
const TERMS = LEGAL_VERSION
const OLD_TERMS = '2026-01-01'
const LOGIN_FAILED = { statusCode: 401, message: '邮箱或密码错误' }
const INVALID_REQUEST = { statusCode: 400, message: '请求格式不正确' }
const MINUTE_MS = 60_000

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

afterEach(releaseHolds)

async function insertUser(
  target: TestApp = testApp,
  { email = EMAIL, nickname = '小明' as string | null, terms = TERMS, status = 1 } = {},
): Promise<string> {
  const rows = await target.dataSource.query<{ id: string }[]>(
    `INSERT INTO users (email, password_hash, nickname, terms_version, status)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [email, passwordHash, nickname, terms, status],
  )
  return rows[0].id
}

function login(email = EMAIL, password = PASSWORD, target: TestApp = testApp) {
  return target.http.post('/api/auth/login').send({ email, password })
}

function loginApp(email = EMAIL, password = PASSWORD) {
  return login(email, password).set('X-Client', 'app')
}

async function failLogins(times: number): Promise<void> {
  for (let i = 0; i < times; i++) await login(EMAIL, WRONG_PASSWORD).expect(401)
}

async function failureState() {
  const rows = await testApp.dataSource.query<
    { failed_login_count: number; locked_until: Date | null }[]
  >('SELECT failed_login_count, locked_until FROM users')
  return rows[0]
}

async function sessionCount(): Promise<number> {
  const rows = await testApp.dataSource.query<unknown[]>('SELECT 1 FROM auth_sessions')
  return rows.length
}

function decode(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, 'base64url').toString()) as Record<string, unknown>
}

async function verifyWithPublishedKey(token: string) {
  const [header, payload, signature] = token.split('.')
  const res = await testApp.http.get('/api/auth/jwks.json').expect(200)
  const key = (res.body as { keys: Jwk[] }).keys.find((jwk) => jwk.kid === decode(header).kid)
  expect(key).toBeDefined()
  const valid = verify(
    'RSA-SHA256',
    Buffer.from(`${header}.${payload}`),
    createPublicKey({ key: { ...(key as Jwk) }, format: 'jwk' }),
    Buffer.from(signature, 'base64url'),
  )
  return { valid, header: decode(header), claims: decode(payload) }
}

describe('邮箱密码登录', () => {
  it('网页登录成功', async () => {
    await insertUser()

    const res = await login('ALICE@example.com').set('Origin', 'http://localhost:5174').expect(200)

    expect(res.body).toEqual({ status: 'active' })
    const cookies = res.get('Set-Cookie') ?? []
    expect(cookies.map((cookie) => cookie.split('=')[0]).sort()).toEqual([
      'cx_access',
      'cx_refresh',
    ])
    expect(await sessionCount()).toBe(1)
  })

  it.each([['ALICE@example.com'], ['  alice@Example.COM ']])(
    '网页登录成功：邮箱 %j 不区分大小写与首尾空格',
    async (email) => {
      await insertUser()

      await loginApp(email).expect(200)
    },
  )

  it('网页登录需重新同意协议', async () => {
    await insertUser(testApp, { terms: OLD_TERMS })

    const res = await login().expect(200)

    expect(res.body).toEqual({ status: 'terms_required' })
    const cookies = res.get('Set-Cookie') ?? []
    expect(cookies).toHaveLength(2)
    expect(cookies.find((c) => c.startsWith('cx_refresh='))).toMatch(/^cx_refresh=[\w-]{43};/)
    expect(cookies.find((c) => c.startsWith('cx_access='))).toMatch(
      /^cx_access=;.*Expires=Thu, 01 Jan 1970/,
    )
    expect(await sessionCount()).toBe(1)
  })

  it('App 登录不受协议版本影响', async () => {
    await insertUser(testApp, { terms: OLD_TERMS })

    const res = await loginApp().expect(200)

    expect(Object.keys(res.body as object).sort()).toEqual(['accessToken', 'refreshToken'])
    expect(res.headers['set-cookie']).toBeUndefined()
  })

  it.each([
    ['邮箱不存在', 'nobody@example.com', PASSWORD, 1],
    ['密码错误', EMAIL, WRONG_PASSWORD, 1],
    ['邮箱格式不对', 'not-an-email', PASSWORD, 1],
    ['账号已封禁', EMAIL, PASSWORD, 3],
  ])('失败时不区分原因：%s', async (_name, email, password, status) => {
    await insertUser(testApp, { status })

    const res = await login(email, password).expect(401)

    expect(res.body).toEqual(LOGIN_FAILED)
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await sessionCount()).toBe(0)
  })

  it('失败时不区分原因：核对密码之后账号被改密或封禁，建不出会话', async () => {
    await insertUser()
    const create = vi.spyOn(testApp.app.get(SessionService), 'create').mockResolvedValueOnce(null)
    try {
      const res = await login().expect(401)

      expect(res.body).toEqual(LOGIN_FAILED)
      expect(res.headers['set-cookie']).toBeUndefined()
      expect(create).toHaveBeenCalledOnce()
    } finally {
      create.mockRestore()
    }
  })

  it.each([
    ['email 是数组', { email: [EMAIL], password: PASSWORD }],
    ['password 是数字', { email: EMAIL, password: 12345678 }],
    ['password 缺失', { email: EMAIL }],
    ['password 超长', { email: EMAIL, password: 'a'.repeat(257) }],
  ])('邮箱密码登录：%s 返回 400 而不是 500', async (_name, payload) => {
    const res = await testApp.http.post('/api/auth/login').send(payload).expect(400)

    expect(res.body).toEqual(INVALID_REQUEST)
  })
})

describe('连续输错密码后锁定', () => {
  it('失败时不区分原因：账号先锁定后封禁，仍是统一的 401', async () => {
    await insertUser(testApp, { status: 3 })
    await testApp.dataSource.query('UPDATE users SET locked_until = $1', [
      new Date(testApp.clock.now().getTime() + 15 * MINUTE_MS),
    ])

    const res = await login().expect(401)

    expect(res.body).toEqual(LOGIN_FAILED)
  })

  it('第 5 次后锁定：20 个并发错误密码只核对 5 次', async () => {
    await insertUser()

    // 20 个请求全部进来之前不让任何一个读账号：不排队的话它们都会读到未锁定
    const read = hold(testApp.app.get(UserRepository), 'findByEmail')
    const entered = arrivalsOf(testApp.app.get(AuthService), 'login', 20)

    const pending = Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        login(i % 2 ? EMAIL.toUpperCase() : EMAIL, WRONG_PASSWORD),
      ),
    )
    await entered
    read.release()
    const responses = await pending

    const statuses = responses.map((res) => res.status).sort()
    expect(statuses).toEqual([...Array<number>(5).fill(401), ...Array<number>(15).fill(429)])
  })

  it('4 次不锁，锁定期满可再登录：并发的正确登录全部成功', async () => {
    await insertUser()
    await failLogins(4)

    const responses = await Promise.all(Array.from({ length: 8 }, () => loginApp()))

    expect(responses.map((res) => res.status)).toEqual(Array<number>(8).fill(200))
    expect(await sessionCount()).toBe(8)
  })

  it('连续输错密码后锁定：计数与清零的更新时间取自注入的时钟', async () => {
    await insertUser()
    const updatedAt = async () =>
      (await testApp.dataSource.query<{ updated_at: Date }[]>('SELECT updated_at FROM users'))[0]
        .updated_at

    testApp.clock.advance(60 * MINUTE_MS)
    await failLogins(1)
    expect(await updatedAt()).toEqual(testApp.clock.now())

    testApp.clock.advance(60 * MINUTE_MS)
    await login().expect(200)
    expect(await updatedAt()).toEqual(testApp.clock.now())
  })

  it('第 5 次后锁定', async () => {
    await insertUser()
    await failLogins(5)

    const res = await login().expect(429)

    expect(res.body).toEqual({
      statusCode: 429,
      message: '登录失败次数过多，账号已临时锁定，请 15 分钟后再试',
      retryAfterSeconds: 900,
    })
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await sessionCount()).toBe(0)
  })

  it('4 次不锁，锁定期满可再登录：输错 4 次', async () => {
    await insertUser()
    await failLogins(4)

    await login().expect(200)
  })

  it('4 次不锁，锁定期满可再登录：15 分钟后计数从 0 开始', async () => {
    await insertUser()
    await failLogins(5)

    testApp.clock.advance(14 * MINUTE_MS)
    const locked = await login().expect(429)
    expect(locked.body).toMatchObject({ retryAfterSeconds: 60 })

    testApp.clock.advance(MINUTE_MS + 1000)
    await login().expect(200)
    expect(await failureState()).toEqual({ failed_login_count: 0, locked_until: null })

    await failLogins(4)
    await login().expect(200)
  })

  it('连续输错密码后锁定：登录成功清零计数', async () => {
    await insertUser()
    await failLogins(3)
    await login().expect(200)
    expect(await failureState()).toEqual({ failed_login_count: 0, locked_until: null })

    await failLogins(4)
    await login().expect(200)
  })

  it('连续输错密码后锁定：并发失败原子计数', async () => {
    await insertUser()

    const responses = await Promise.all(
      Array.from({ length: 5 }, () => login(EMAIL, WRONG_PASSWORD)),
    )

    expect(responses.map((res) => res.status)).toEqual([401, 401, 401, 401, 401])
    await login().expect(429)
  })
})

describe('账号表接收迁入的账号', () => {
  it('迁入账号直接登录', async () => {
    const salt = randomBytes(16)
    const key = scryptSync(PASSWORD, salt, 64, { N: 16384, r: 8, p: 1 })
    const stored = `scrypt$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`
    await testApp.dataSource.query(
      'INSERT INTO users (id, email, password_hash) VALUES (7, $1, $2)',
      [EMAIL, stored],
    )

    const res = await loginApp().expect(200)

    const token = await verifyWithPublishedKey((res.body as { accessToken: string }).accessToken)
    expect(token.valid).toBe(true)
    expect(token.claims.sub).toBe('7')
  })
})

describe('访问令牌的格式', () => {
  it('用公钥可校验', async () => {
    const id = await insertUser()

    const res = await loginApp().expect(200)

    const { valid, header, claims } = await verifyWithPublishedKey(
      (res.body as { accessToken: string }).accessToken,
    )
    expect(valid).toBe(true)
    expect(header.alg).toBe('RS256')
    expect(claims).toMatchObject({
      sub: id,
      iss: 'http://localhost:5174',
      aud: 'curryxu',
      nickname: '小明',
    })
    expect((claims.exp as number) - (claims.iat as number)).toBe(900)
  })

  it('没有昵称的账号', async () => {
    await insertUser(testApp, { nickname: null })

    const res = await loginApp().expect(200)

    const { claims } = await verifyWithPublishedKey(
      (res.body as { accessToken: string }).accessToken,
    )
    expect(claims).not.toHaveProperty('nickname')
  })
})

describe('网页会话 Cookie 的属性', () => {
  function cookiesOf(res: { get(name: 'Set-Cookie'): string[] | undefined }) {
    const cookies = res.get('Set-Cookie') ?? []
    return {
      access: cookies.find((cookie) => cookie.startsWith('cx_access=')) ?? '',
      refresh: cookies.find((cookie) => cookie.startsWith('cx_refresh=')) ?? '',
    }
  }

  it('本机配置下登录', async () => {
    await insertUser()

    const { access, refresh } = cookiesOf(await login().expect(200))

    for (const part of ['Path=/;', 'HttpOnly', 'SameSite=Lax', 'Max-Age=900;']) {
      expect(access).toContain(part)
    }
    for (const part of ['Path=/api/auth;', 'HttpOnly', 'SameSite=Strict', 'Max-Age=34560000;']) {
      expect(refresh).toContain(part)
    }
    for (const cookie of [access, refresh]) {
      expect(cookie).not.toContain('Domain')
      expect(cookie).not.toContain('Secure')
    }
  })

  describe('线上配置', () => {
    let online: TestApp

    beforeAll(async () => {
      online = await startTestApp({
        config: { siteOrigin: 'https://curryxu.com', cookieDomain: 'curryxu.com' },
      })
    })
    afterAll(async () => {
      await online?.close()
    })

    it('线上配置下登录', async () => {
      await insertUser(online)

      const res = await login(EMAIL, PASSWORD, online)
        .set('Origin', 'https://curryxu.com')
        .expect(200)

      const { access, refresh } = cookiesOf(res)
      for (const part of [
        'Domain=curryxu.com',
        'Path=/;',
        'HttpOnly',
        'Secure',
        'SameSite=Lax',
        'Max-Age=900;',
      ]) {
        expect(access).toContain(part)
      }
      for (const part of [
        'Path=/api/auth;',
        'HttpOnly',
        'Secure',
        'SameSite=Strict',
        'Max-Age=34560000;',
      ]) {
        expect(refresh).toContain(part)
      }
      expect(refresh).not.toContain('Domain')
    })
  })
})

describe('错误格式与语言', () => {
  it('英文提示', async () => {
    await insertUser()

    const res = await login(EMAIL, WRONG_PASSWORD).set('Accept-Language', 'en').expect(401)

    expect(res.body).toEqual({ statusCode: 401, message: 'Incorrect email or password' })
  })

  it('无法解析的请求与内部错误：登录请求体不是合法 JSON', async () => {
    const res = await testApp.http
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":')
      .expect(400)

    expect(res.body).toEqual(INVALID_REQUEST)
  })
})

describe('响应不缓存', () => {
  it('成功响应', async () => {
    await insertUser()

    const ok = await login().expect(200)
    const jwks = await testApp.http.get('/api/auth/jwks.json').expect(200)

    expect(ok.headers['cache-control']).toBe('no-store')
    expect(jwks.headers['cache-control']).toBe('no-store')
  })

  it('错误响应与协议接口', async () => {
    const res = await login().expect(401)

    expect(res.headers['cache-control']).toBe('no-store')
  })
})

describe('日志不含敏感信息', () => {
  let broken: TestApp

  // 独立的应用：连接池要在用例里销毁
  beforeAll(async () => {
    broken = await startTestApp()
  })
  afterAll(async () => {
    await broken?.close()
  })

  it('内部错误', async () => {
    await broken.dataSource.destroy()
    const output = captureOutput()
    try {
      const res = await login(EMAIL, PASSWORD, broken).expect(500)

      expect(res.body).toEqual({ statusCode: 500, message: '服务暂时不可用，请稍后再试' })
      await vi.waitFor(() => expect(output.text()).toContain('request_failed'))
      expect(output.text()).not.toContain(EMAIL)
      expect(output.text()).not.toContain(PASSWORD)
    } finally {
      vi.restoreAllMocks()
    }
  })
})
