import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { hashPassword } from '../../src/auth/password.util'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { captureOutput } from '../capture-output'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const BOB = 'bob@example.com'
const PASSWORD = 'Passw0rd1'
const SECRETARY = 'http://localhost:5173'
const BLOG = 'http://localhost:3001'
const EVIL = 'https://evil.example'
const OLD_TERMS = '2026-01-01'
const REFRESH_EXPIRED = { statusCode: 401, message: 'refresh token 已过期，请重新登录' }
const REQUEST_INVALID = { statusCode: 400, message: '请求格式不正确' }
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
afterEach(() => {
  vi.restoreAllMocks()
})

async function insertUser({
  email = EMAIL,
  language = null as 'zh' | 'en' | null,
  terms = LEGAL_VERSION,
} = {}): Promise<string> {
  const rows = await testApp.dataSource.query<{ id: string }[]>(
    `INSERT INTO users (email, password_hash, nickname, language, terms_version)
     VALUES ($1, $2, '小艾', $3, $4) RETURNING id`,
    [email, passwordHash, language, terms],
  )
  return rows[0].id
}

// App 登录拿到的刷新令牌和网页 Cookie 里的是同一种东西
async function newToken(email = EMAIL): Promise<string> {
  const res = await testApp.http
    .post('/api/auth/login')
    .set('X-Client', 'app')
    .send({ email, password: PASSWORD })
    .expect(200)
  return (res.body as { refreshToken: string }).refreshToken
}

function change(token: string | undefined, body: object) {
  const req = testApp.http.post('/api/auth/language')
  if (token !== undefined) req.set('Cookie', `cx_refresh=${token}`)
  return req.send(body)
}

function session(token: string) {
  return testApp.http.get('/api/auth/session').set('Cookie', `cx_refresh=${token}`).expect(200)
}

function accounts() {
  return testApp.dataSource.query<{ email: string; language: string | null }[]>(
    'SELECT email, language FROM users ORDER BY email',
  )
}

function expiries() {
  return testApp.dataSource.query<{ expires_at: Date }[]>(
    'SELECT expires_at FROM auth_sessions ORDER BY id',
  )
}

describe('网页保存账号语言', () => {
  it('网页保存账号语言：保存成功', async () => {
    const id = await insertUser()
    const bob = await insertUser({ email: BOB })
    await newToken(BOB)
    const token = await newToken()
    const before = await expiries()
    testApp.clock.advance(DAY_MS)
    const output = captureOutput()

    const res = await change(token, { language: 'en', userId: bob }).expect(200)

    const logs = output.lines()
    vi.restoreAllMocks()
    expect(res.body).toStrictEqual({ language: 'en' })
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await accounts()).toEqual([
      { email: EMAIL, language: 'en' },
      { email: BOB, language: null },
    ])
    expect(await expiries()).toEqual(before)
    expect(logs).toHaveLength(1)
    expect(JSON.parse(logs[0])).toMatchObject({
      message: { event: 'language_changed', userId: id },
      context: 'Account',
    })
    expect(logs[0]).not.toContain('"en"')
    expect(logs[0]).not.toContain(EMAIL)
    expect(logs[0]).not.toContain(token)
  })

  it.each([
    ['zh-CN', { language: 'zh-CN' }],
    ['fr', { language: 'fr' }],
    ['空串', { language: '' }],
    ['数字', { language: 5 }],
    ['缺字段', {}],
  ])('网页保存账号语言：不认识的值（%s）', async (_name, body) => {
    await insertUser({ language: 'en' })

    const res = await change(await newToken(), body).expect(400)

    expect(res.body).toEqual(REQUEST_INVALID)
    expect(await accounts()).toEqual([{ email: EMAIL, language: 'en' }])
  })

  it('网页保存账号语言：没有会话或协议过期', async () => {
    await insertUser()
    await insertUser({ email: BOB, terms: OLD_TERMS })
    const token = await newToken()
    const before = await accounts()

    const anonymous = await change(undefined, { language: 'zh' }).expect(401)
    const forged = await change('forged', { language: 'zh' }).expect(401)
    const app = await change(token, { language: 'zh' }).set('X-Client', 'app').expect(401)
    const stale = await change(await newToken(BOB), { language: 'zh' }).expect(403)
    await change(token, { language: 'zh' }).set('Origin', SECRETARY).expect(403)

    expect(anonymous.body).toEqual(REFRESH_EXPIRED)
    const cleared = [...(forged.get('Set-Cookie') ?? [])].sort()
    expect(cleared).toHaveLength(2)
    expect(cleared[0]).toMatch(/^cx_access=;/)
    expect(cleared[1]).toMatch(/^cx_refresh=;/)
    expect(app.headers['set-cookie']).toBeUndefined()
    expect(stale.body).toEqual({ statusCode: 403, message: '请先阅读并同意最新版用户协议' })
    expect(await accounts()).toEqual(before)
  })

  it('网页保存账号语言：从博客保存', async () => {
    await insertUser()
    await insertUser({ email: BOB, terms: OLD_TERMS })
    const fromBlog = (token?: string) => change(token, { language: 'en' }).set('Origin', BLOG)

    const saved = await fromBlog(await newToken()).expect(200)
    const anonymous = await fromBlog().expect(401)
    const stale = await fromBlog(await newToken(BOB)).expect(403)

    for (const res of [saved, anonymous, stale]) {
      expect(res.headers['access-control-allow-origin']).toBe(BLOG)
    }
    // 博客要带凭证才读得到失败应答
    for (const res of [anonymous, stale]) {
      expect(res.headers['access-control-allow-credentials']).toBe('true')
    }
    expect(await accounts()).toEqual([
      { email: EMAIL, language: 'en' },
      { email: BOB, language: null },
    ])
  })

  it.each([SECRETARY, EVIL])(
    '网页写请求的来源校验：秘书地址和其他网站不能保存语言（%s）',
    async (origin) => {
      await insertUser()

      await change(await newToken(), { language: 'en' })
        .set('Origin', origin)
        .expect(403)

      expect(await accounts()).toEqual([{ email: EMAIL, language: null }])
    },
  )
})

describe('账号语言的更新计数', () => {
  function revisions() {
    return testApp.dataSource.query<{ email: string; language_rev: number }[]>(
      'SELECT email, language_rev FROM users ORDER BY email',
    )
  }

  it('账号语言的更新计数：同样的值', async () => {
    await insertUser()
    await insertUser({ email: BOB, terms: OLD_TERMS })
    const token = await newToken()

    await change(token, { language: 'en' }).expect(200)
    expect(await revisions()).toEqual([
      { email: EMAIL, language_rev: 1 },
      { email: BOB, language_rev: 0 },
    ])
    await change(token, { language: 'en' }).expect(200)
    const after = [
      { email: EMAIL, language_rev: 2 },
      { email: BOB, language_rev: 0 },
    ]
    expect(await revisions()).toEqual(after)

    await change(token, { language: 'fr' }).expect(400)
    await change(undefined, { language: 'en' }).expect(401)
    await change(await newToken(BOB), { language: 'en' }).expect(403)
    expect(await revisions()).toEqual(after)
  })
})

describe('会话状态带账号语言', () => {
  it('会话状态带账号语言：记过与没记过', async () => {
    await insertUser({ language: 'en' })
    await insertUser({ email: BOB })

    const alice = await session(await newToken())
    const bob = await session(await newToken(BOB))

    expect(alice.body).toHaveProperty('user.language', 'en')
    expect(bob.body).toHaveProperty('user.language', null)
  })

  it('会话状态带账号语言：记过与没记过（待同意协议时也带）', async () => {
    await insertUser({ language: 'zh', terms: OLD_TERMS })

    const res = await session(await newToken())

    expect(res.body).toMatchObject({ status: 'terms_required', user: { language: 'zh' } })
  })

  it('会话状态带账号语言：注销后重新注册', async () => {
    await insertUser({ language: 'en' })
    await testApp.http
      .post('/api/auth/account/delete')
      .set('X-Client', 'app')
      .send({ refreshToken: await newToken() })
      .expect(200)
    await testApp.http
      .post('/api/auth/email/send-code')
      .send({ email: EMAIL, purpose: 'register' })
      .expect(200)
    const registered = await testApp.http
      .post('/api/auth/register')
      .set('X-Client', 'app')
      .send({
        email: EMAIL,
        password: PASSWORD,
        nickname: '小艾',
        code: testApp.email.lastCode(),
        termsVersion: LEGAL_VERSION,
      })
      .expect(201)

    const res = await session((registered.body as { refreshToken: string }).refreshToken)

    expect(res.body).toHaveProperty('user.language', null)
  })
})

describe('访问令牌带账号语言', () => {
  const claimsOf = (accessToken: string) =>
    JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString()) as object

  async function refreshedClaims(refreshToken: string) {
    const res = await testApp.http
      .post('/api/auth/refresh')
      .set('X-Client', 'app')
      .send({ refreshToken })
      .expect(200)
    return claimsOf((res.body as { accessToken: string }).accessToken)
  }

  it('访问令牌带账号语言：没记过语言（刚注册的账号）', async () => {
    await testApp.http
      .post('/api/auth/email/send-code')
      .send({ email: EMAIL, purpose: 'register' })
      .expect(200)
    const res = await testApp.http
      .post('/api/auth/register')
      .set('X-Client', 'app')
      .send({
        email: EMAIL,
        password: PASSWORD,
        nickname: '小艾',
        code: testApp.email.lastCode(),
        termsVersion: LEGAL_VERSION,
      })
      .expect(201)

    const claims = claimsOf((res.body as { accessToken: string }).accessToken)

    expect(claims).toHaveProperty('language_rev', 0)
    expect(claims).not.toHaveProperty('language')
  })

  it('访问令牌带账号语言：记过语言（保存后续期和登录）', async () => {
    await insertUser()
    const token = await newToken()
    await change(token, { language: 'zh' }).expect(200)
    await change(token, { language: 'en' }).expect(200)
    const expected = { language: 'en', language_rev: 2 }

    expect(await refreshedClaims(token)).toMatchObject(expected)

    const login = await testApp.http
      .post('/api/auth/login')
      .set('X-Client', 'app')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200)
    expect(claimsOf((login.body as { accessToken: string }).accessToken)).toMatchObject(expected)
  })
})
