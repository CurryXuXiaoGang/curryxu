import { createHash } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { hashPassword } from '../../src/auth/password.util'
import { VerificationCodeService } from '../../src/codes/verification-code.service'
import { SessionRepository } from '../../src/sessions/session.repository'
import { SessionService } from '../../src/sessions/session.service'
import { hold, releaseHolds } from './gate'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const PASSWORD = 'Passw0rd1'
const TERMS = LEGAL_VERSION
const OLD_TERMS = '2026-01-01'
const ORIGIN = 'http://localhost:5174'
const REFRESH_EXPIRED = { statusCode: 401, message: 'refresh token 已过期，请重新登录' }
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
  await testApp.dataSource.query(
    'TRUNCATE users, auth_verification_codes, auth_email_quota CASCADE',
  )
  testApp.email.reset()
})

afterEach(releaseHolds)

async function insertUser({ email = EMAIL, terms = TERMS } = {}): Promise<string> {
  const rows = await testApp.dataSource.query<{ id: string }[]>(
    `INSERT INTO users (email, password_hash, nickname, terms_version)
     VALUES ($1, $2, '小明', $3) RETURNING id`,
    [email, passwordHash, terms],
  )
  return rows[0].id
}

// App 登录拿到的刷新令牌和网页 Cookie 里的是同一种东西，测试里两边通用
async function newToken(email = EMAIL): Promise<string> {
  const res = await testApp.http
    .post('/api/auth/login')
    .set('X-Client', 'app')
    .send({ email, password: PASSWORD })
    .expect(200)
  return (res.body as { refreshToken: string }).refreshToken
}

function refreshApp(refreshToken: string) {
  return testApp.http.post('/api/auth/refresh').set('X-Client', 'app').send({ refreshToken })
}

function webPost(path: 'refresh' | 'logout', token?: string) {
  const req = testApp.http.post(`/api/auth/${path}`).set('Origin', ORIGIN)
  return token === undefined ? req : req.set('Cookie', `cx_refresh=${token}`)
}

function query(token?: string) {
  const req = testApp.http.get('/api/auth/session')
  return token === undefined ? req : req.set('Cookie', `cx_refresh=${token}`)
}

// 直接插入、没改过密码和昵称的账号在会话状态里的资料
function freshProfile(termsVersion: string) {
  return {
    createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/) as string,
    passwordUpdatedAt: null,
    termsVersion,
    termsAgreedAt: null,
    nicknameRev: 0,
    language: null,
  }
}

function cookiesOf(res: { get(name: 'Set-Cookie'): string[] | undefined }) {
  return [...(res.get('Set-Cookie') ?? [])].sort()
}

function expectCleared(cookie: string | undefined, name: string, path: string) {
  expect(cookie).toMatch(new RegExp(`^${name}=;`))
  expect(cookie).toContain(`Path=${path};`)
  expect(cookie).toContain('Expires=Thu, 01 Jan 1970')
  expect(cookie).not.toContain('Domain')
}

function expectBothCleared(res: { get(name: 'Set-Cookie'): string[] | undefined }) {
  const cookies = cookiesOf(res)
  expect(cookies).toHaveLength(2)
  expectCleared(cookies[0], 'cx_access', '/')
  expectCleared(cookies[1], 'cx_refresh', '/api/auth')
}

async function expiries(): Promise<number[]> {
  const rows = await testApp.dataSource.query<{ expires_at: Date }[]>(
    'SELECT expires_at FROM auth_sessions ORDER BY id',
  )
  return rows.map((row) => row.expires_at.getTime())
}

async function count(table: string): Promise<number> {
  const rows = await testApp.dataSource.query<unknown[]>(`SELECT 1 FROM ${table}`)
  return rows.length
}

function ban() {
  return testApp.dataSource.query('UPDATE users SET status = 3')
}

describe('会话续期', () => {
  it('并发续期都成功', async () => {
    await insertUser()
    const token = await newToken()

    // 两个请求都读到会话之后才放行续期
    const extend = hold(testApp.app.get(SessionService), 'extend', 2)

    const pending = Promise.all([refreshApp(token), refreshApp(token)])
    await extend.reached
    extend.release()
    const responses = await pending

    for (const res of responses) {
      expect(res.status).toBe(200)
      expect(Object.keys(res.body as object).sort()).toEqual(['accessToken', 'refreshToken'])
      expect((res.body as { refreshToken: string }).refreshToken).toBe(token)
      expect(res.headers['set-cookie']).toBeUndefined()
    }
  })

  it('续期只改本人的会话：用户编号对不上时不动', async () => {
    const owner = await insertUser()
    const other = await insertUser({ email: 'bob@example.com' })
    await newToken()
    const [{ id }] = await testApp.dataSource.query<{ id: string }[]>(
      'SELECT id FROM auth_sessions',
    )
    const before = await expiries()
    const now = testApp.clock.now()
    const later = new Date(now.getTime() + 31 * DAY_MS)
    const sessions = testApp.app.get(SessionRepository)

    expect(await sessions.extend({ id, userId: other }, later, now)).toBeNull()
    expect(await expiries()).toEqual(before)
    expect(await sessions.extend({ id, userId: owner }, later, now)).toEqual({ mfa: false })
    expect(await expiries()).toEqual([later.getTime()])
  })

  it('续期延长有效期', async () => {
    await insertUser()
    const token = await newToken()

    testApp.clock.advance(29 * DAY_MS)
    await refreshApp(token).expect(200)
    expect(await expiries()).toEqual([testApp.clock.now().getTime() + 30 * DAY_MS])
    testApp.clock.advance(29 * DAY_MS)
    await refreshApp(token).expect(200)
  })

  it('失效的会话：超过 30 天未续期', async () => {
    await insertUser()
    const token = await newToken()
    testApp.clock.advance(30 * DAY_MS)

    const res = await refreshApp(token).expect(401)

    expect(res.body).toEqual(REFRESH_EXPIRED)
  })

  it('失效的会话：已退出', async () => {
    await insertUser()
    const token = await newToken()
    await testApp.http
      .post('/api/auth/logout')
      .set('X-Client', 'app')
      .send({ refreshToken: token })
      .expect(200)

    await refreshApp(token).expect(401)
  })

  it('失效的会话：账号已封禁，不延长会话', async () => {
    await insertUser()
    const token = await newToken()
    const before = await expiries()
    await ban()
    testApp.clock.advance(DAY_MS)

    await refreshApp(token).expect(401)
    const web = await webPost('refresh', token).expect(401)

    expectBothCleared(web)
    expect(await expiries()).toEqual(before)
  })

  it('失效的会话：查到会话之后被删掉', async () => {
    await insertUser()
    const token = await newToken()
    const extend = vi.spyOn(testApp.app.get(SessionService), 'extend').mockResolvedValueOnce(null)
    try {
      await refreshApp(token).expect(401)
      expect(extend).toHaveBeenCalledOnce()
    } finally {
      extend.mockRestore()
    }
  })

  it('网页未同意新版协议', async () => {
    await insertUser({ terms: OLD_TERMS })
    const token = await newToken()
    const before = await expiries()
    testApp.clock.advance(DAY_MS)

    const web = await webPost('refresh', token).expect(401)

    expect(web.body).toEqual(REFRESH_EXPIRED)
    const cookies = cookiesOf(web)
    expect(cookies).toHaveLength(1)
    expectCleared(cookies[0], 'cx_access', '/')
    expect(await expiries()).toEqual(before)
    await refreshApp(token).expect(200)
  })

  it.each([
    ['缺失', {}],
    ['是数字', { refreshToken: 1 }],
    ['是伪造值', { refreshToken: 'forged' }],
  ])('失效的会话：App 的 refreshToken %s 返回 401', async (_name, payload) => {
    await testApp.http.post('/api/auth/refresh').set('X-Client', 'app').send(payload).expect(401)
  })
})

describe('两种客户端的令牌传递', () => {
  it('App 请求忽略 Cookie', async () => {
    await insertUser()
    const token = await newToken()

    const res = await webPost('refresh', token).set('X-Client', 'app').expect(401)

    expect(res.headers['set-cookie']).toBeUndefined()
  })

  it('网页请求忽略请求体里的令牌', async () => {
    await insertUser()
    const token = await newToken()

    await webPost('refresh').send({ refreshToken: token }).expect(401)
  })
})

describe('网页会话 Cookie 的属性', () => {
  it('续期只重发访问令牌', async () => {
    await insertUser()
    const token = await newToken()

    const res = await webPost('refresh', token).expect(200)

    expect(res.body).toEqual({ success: true })
    const cookies = cookiesOf(res)
    expect(cookies).toHaveLength(1)
    expect(cookies[0]).toMatch(/^cx_access=[\w-]+\.[\w-]+\.[\w-]+;/)
    expect(cookies[0]).toContain('Max-Age=900;')
  })

  it('会话失效时清除', async () => {
    await insertUser()
    const token = await newToken()
    testApp.clock.advance(31 * DAY_MS)

    const res = await webPost('refresh', token).expect(401)

    expect(res.body).toEqual(REFRESH_EXPIRED)
    expectBothCleared(res)
  })
})

describe('退出登录', () => {
  it('退出后不能续期', async () => {
    await insertUser()
    const first = await newToken()
    const second = await newToken()

    const res = await webPost('logout', first).expect(200)

    expect(res.body).toEqual({ success: true })
    expectBothCleared(res)
    await refreshApp(first).expect(401)
    await refreshApp(second).expect(200)
  })

  it('无效令牌退出', async () => {
    const res = await webPost('logout', 'forged').expect(200)

    expect(res.body).toEqual({ success: true })
    expectBothCleared(res)
  })

  it.each([
    ['缺失', {}],
    ['是数字', { refreshToken: 1 }],
  ])('无效令牌退出：App 的 refreshToken %s', async (_name, payload) => {
    const res = await testApp.http
      .post('/api/auth/logout')
      .set('X-Client', 'app')
      .send(payload)
      .expect(200)

    expect(res.body).toEqual({ success: true })
    expect(res.headers['set-cookie']).toBeUndefined()
  })
})

describe('查询当前会话状态', () => {
  it('已登录与需要同意协议', async () => {
    const id = await insertUser()
    const oldId = await insertUser({ email: 'bob@example.com', terms: OLD_TERMS })

    const active = await query(await newToken()).expect(200)
    const stale = await query(await newToken('bob@example.com')).expect(200)

    expect(active.body).toEqual({
      status: 'active',
      user: { id, email: EMAIL, nickname: '小明', ...freshProfile(TERMS) },
      totpEnabled: false,
      mfa: false,
    })
    expect(stale.body).toEqual({
      status: 'terms_required',
      user: { id: oldId, email: 'bob@example.com', nickname: '小明', ...freshProfile(OLD_TERMS) },
      totpEnabled: false,
      mfa: false,
    })
    expect(active.headers['set-cookie']).toBeUndefined()
  })

  it('未登录或会话失效：没有 Cookie', async () => {
    const res = await query().expect(200)

    expect(res.body).toEqual({ status: 'anonymous' })
    expect(res.headers['set-cookie']).toBeUndefined()
  })

  it('未登录或会话失效：带了失效的 Cookie', async () => {
    const res = await query('forged').expect(200)

    expect(res.body).toEqual({ status: 'anonymous' })
    expectBothCleared(res)
  })

  it('两种客户端的令牌传递：App 查询会话不读 Cookie', async () => {
    await insertUser()

    const res = await query(await newToken())
      .set('X-Client', 'app')
      .expect(200)

    expect(res.body).toEqual({ status: 'anonymous' })
    expect(res.headers['set-cookie']).toBeUndefined()
  })

  it('查询不续命', async () => {
    await insertUser()
    const token = await newToken()
    testApp.clock.advance(29 * DAY_MS)

    const res = await query(token).expect(200)
    expect(res.body).toMatchObject({ status: 'active' })
    testApp.clock.advance(2 * DAY_MS)

    await refreshApp(token).expect(401)
  })
})

describe('访问令牌带昵称修改次数', () => {
  async function refreshedClaims(token: string) {
    const res = await refreshApp(token).expect(200)
    const { accessToken } = res.body as { accessToken: string }
    return JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString()) as object
  }

  it('访问令牌带昵称修改次数：从未改过', async () => {
    await insertUser()

    expect(await refreshedClaims(await newToken())).toHaveProperty('nickname_rev', 0)
  })

  it('访问令牌带昵称修改次数：改过之后续期', async () => {
    await insertUser()
    const token = await newToken()
    await testApp.dataSource.query(`UPDATE users SET nickname = '阿明', nickname_rev = 2`)

    expect(await refreshedClaims(token)).toMatchObject({ nickname: '阿明', nickname_rev: 2 })
  })
})

describe('会话状态带账号页资料', () => {
  async function sendCode(purpose: 'register' | 'reset_password'): Promise<string> {
    await testApp.http.post('/api/auth/email/send-code').send({ email: EMAIL, purpose }).expect(200)
    return testApp.email.lastCode()
  }

  async function register(): Promise<{ accessToken: string; refreshToken: string }> {
    const res = await testApp.http
      .post('/api/auth/register')
      .set('X-Client', 'app')
      .send({
        email: EMAIL,
        password: PASSWORD,
        nickname: '小明',
        code: await sendCode('register'),
        termsVersion: TERMS,
      })
      .expect(201)
    return res.body as { accessToken: string; refreshToken: string }
  }

  async function account() {
    const [row] = await testApp.dataSource.query<
      {
        created_at: Date
        password_updated_at: Date | null
        terms_version: string
        terms_agreed_at: Date
        nickname_rev: number
      }[]
    >('SELECT * FROM users')
    return row
  }

  it('会话状态带账号页资料：改过密码的账号', async () => {
    await register()
    testApp.clock.advance(DAY_MS)
    await testApp.http
      .post('/api/auth/password/reset')
      .send({ email: EMAIL, code: await sendCode('reset_password'), newPassword: 'Passw0rd2' })
      .expect(200)
    await testApp.dataSource.query('UPDATE users SET nickname_rev = 3')
    const login = await testApp.http
      .post('/api/auth/login')
      .set('X-Client', 'app')
      .send({ email: EMAIL, password: 'Passw0rd2' })
      .expect(200)

    const res = await query((login.body as { refreshToken: string }).refreshToken).expect(200)

    const row = await account()
    const { user } = res.body as { user: Record<string, unknown> }
    expect(user).toMatchObject({
      createdAt: row.created_at.toISOString(),
      passwordUpdatedAt: row.password_updated_at?.toISOString(),
      termsVersion: row.terms_version,
      termsAgreedAt: row.terms_agreed_at.toISOString(),
      nicknameRev: 3,
    })
    expect(Date.parse(user.passwordUpdatedAt as string)).toBeGreaterThan(
      Date.parse(user.createdAt as string),
    )
  })

  it('会话状态带账号页资料：从未改过密码', async () => {
    const { accessToken, refreshToken } = await register()
    const res = await query(refreshToken).expect(200)

    const [, payload] = accessToken.split('.')
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toHaveProperty(
      'nickname_rev',
      0,
    )
    expect(res.body).toHaveProperty('user.passwordUpdatedAt', null)
  })

  it('会话状态带账号页资料：未登录', async () => {
    const res = await query().expect(200)

    expect(res.body).toStrictEqual({ status: 'anonymous' })
  })
})

describe('过期数据每天清理', () => {
  async function seed() {
    await insertUser()
    await testApp.http
      .post('/api/auth/email/send-code')
      .send({ email: EMAIL, purpose: 'reset_password' })
      .expect(200)
    return newToken()
  }

  async function counts() {
    return Promise.all(['auth_verification_codes', 'auth_email_quota', 'auth_sessions'].map(count))
  }

  it('清理过期的三种数据', async () => {
    const token = await seed()
    testApp.clock.advance(30 * DAY_MS + 1)

    await testApp.app.get(VerificationCodeService).purgeOld()

    expect(await counts()).toEqual([0, 0, 0])
    await refreshApp(token).expect(401)
  })

  it('保留未过期的数据', async () => {
    const token = await seed()
    testApp.clock.advance(DAY_MS - 1000)

    await testApp.app.get(VerificationCodeService).purgeOld()

    expect(await counts()).toEqual([1, 1, 1])
    await refreshApp(token).expect(200)
  })

  it('清理过期的三种数据：只删过期的会话行', async () => {
    await insertUser()
    await newToken()
    testApp.clock.advance(20 * DAY_MS)
    const token = await newToken()
    testApp.clock.advance(11 * DAY_MS)

    await testApp.app.get(VerificationCodeService).purgeOld()

    const rows = await testApp.dataSource.query<{ token_hash: string }[]>(
      'SELECT token_hash FROM auth_sessions',
    )
    expect(rows).toEqual([{ token_hash: createHash('sha256').update(token).digest('hex') }])
  })
})
