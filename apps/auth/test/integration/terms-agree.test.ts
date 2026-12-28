import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { hashPassword } from '../../src/auth/password.util'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const PASSWORD = 'Passw0rd1'
const TERMS = LEGAL_VERSION
const OLD_TERMS = '2026-01-01'
const ORIGIN = 'http://localhost:5174'
const SECRETARY_ORIGIN = 'http://localhost:5173'
const AGREED_AT = new Date('2026-01-02T00:00:00Z')
const TERMS_REQUIRED = { statusCode: 400, message: '请先阅读并同意最新版用户协议' }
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
})

async function insertUser({ email = EMAIL, terms = OLD_TERMS } = {}): Promise<void> {
  await testApp.dataSource.query(
    `INSERT INTO users (email, password_hash, nickname, terms_version, terms_agreed_at)
     VALUES ($1, $2, '小明', $3, $4)`,
    [email, passwordHash, terms, AGREED_AT],
  )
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

function webPost(path: 'refresh' | 'logout' | 'terms/agree', token?: string) {
  const req = testApp.http.post(`/api/auth/${path}`).set('Origin', ORIGIN)
  return token === undefined ? req : req.set('Cookie', `cx_refresh=${token}`)
}

function agree(token?: string, body: object = { version: TERMS }) {
  return webPost('terms/agree', token).send(body)
}

async function consent(email = EMAIL) {
  const rows = await testApp.dataSource.query<{ terms_version: string; terms_agreed_at: Date }[]>(
    'SELECT terms_version, terms_agreed_at FROM users WHERE email = $1',
    [email],
  )
  return { version: rows[0].terms_version, agreedAt: rows[0].terms_agreed_at.getTime() }
}

const UNCHANGED = { version: OLD_TERMS, agreedAt: AGREED_AT.getTime() }

function expectBothCleared(res: { get(name: 'Set-Cookie'): string[] | undefined }) {
  const cookies = [...(res.get('Set-Cookie') ?? [])].sort()
  expect(cookies).toHaveLength(2)
  expect(cookies[0]).toMatch(/^cx_access=;.*Expires=Thu, 01 Jan 1970/)
  expect(cookies[1]).toMatch(/^cx_refresh=;.*Expires=Thu, 01 Jan 1970/)
}

describe('网页确认新版协议', () => {
  it('网页确认新版协议：同意后可以续期', async () => {
    await insertUser()
    await insertUser({ email: 'bob@example.com' })
    const token = await newToken()
    testApp.clock.advance(DAY_MS)

    const res = await agree(token).expect(200)

    expect(res.body).toEqual({ success: true })
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await consent()).toEqual({ version: TERMS, agreedAt: testApp.clock.now().getTime() })
    expect(await consent('bob@example.com')).toEqual(UNCHANGED)
    const refreshed = await webPost('refresh', token).expect(200)
    expect(refreshed.get('Set-Cookie')).toEqual([expect.stringMatching(/^cx_access=[\w-]+\./)])
  })

  it.each([
    ['是旧版本', { version: OLD_TERMS }],
    ['缺失', {}],
    ['是数字', { version: 123 }],
    ['是数组', { version: [TERMS] }],
  ])('网页确认新版协议：版本号不对，version %s', async (_name, body) => {
    await insertUser()
    const token = await newToken()

    const res = await agree(token, body).expect(400)

    expect(res.body).toEqual(TERMS_REQUIRED)
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await consent()).toEqual(UNCHANGED)
    await webPost('refresh', token).expect(401)
  })

  it('网页确认新版协议：没有有效会话，缺少 Cookie', async () => {
    const res = await agree().expect(401)

    expectBothCleared(res)
  })

  it('网页确认新版协议：没有有效会话，会话已过期', async () => {
    await insertUser()
    const token = await newToken()
    testApp.clock.advance(30 * DAY_MS)

    const res = await agree(token).expect(401)

    expectBothCleared(res)
    expect(await consent()).toEqual(UNCHANGED)
  })

  it('网页确认新版协议：没有有效会话，已退出', async () => {
    await insertUser()
    const token = await newToken()
    await webPost('logout', token).expect(200)

    const res = await agree(token).expect(401)

    expectBothCleared(res)
    expect(await consent()).toEqual(UNCHANGED)
  })

  it('网页确认新版协议：没有有效会话，App 请求不读 Cookie', async () => {
    await insertUser()
    const token = await newToken()

    const res = await agree(token).set('X-Client', 'app').expect(401)

    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await consent()).toEqual(UNCHANGED)
  })

  it('网页确认新版协议：同意不延长会话', async () => {
    await insertUser()
    const token = await newToken()
    testApp.clock.advance(29 * DAY_MS)

    await agree(token).expect(200)
    testApp.clock.advance(2 * DAY_MS)

    await webPost('refresh', token).expect(401)
  })

  it('网页确认新版协议：重复同意保留原同意时间', async () => {
    await insertUser({ terms: TERMS })
    const token = await newToken()
    testApp.clock.advance(DAY_MS)

    await agree(token).expect(200)

    expect(await consent()).toEqual({ version: TERMS, agreedAt: AGREED_AT.getTime() })
  })
})

describe('换协议版本后的续期', () => {
  it('换版本后：网页续期被拦，同意后恢复，App 续期照常', async () => {
    // 上一版写死，发布日期改动时本例不用改
    await insertUser({ terms: '2026-12-23' })
    const token = await newToken()

    await webPost('refresh', token).expect(401)
    await testApp.http
      .post('/api/auth/refresh')
      .set('X-Client', 'app')
      .send({ refreshToken: token })
      .expect(200)
    await agree(token).expect(200)
    await webPost('refresh', token).expect(200)
  })
})

describe('正文版本号一致：上一版账号要重新同意', () => {
  it('正文版本号一致：2026-12-27 账号网页需重新同意，App 续期不受影响', async () => {
    await insertUser({ terms: '2026-12-27' })
    const appToken = await newToken()
    await testApp.http
      .post('/api/auth/refresh')
      .set('X-Client', 'app')
      .send({ refreshToken: appToken })
      .expect(200)

    const login = await testApp.http
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200)
    expect(login.body).toEqual({ status: 'terms_required' })
    const cookie = (login.get('Set-Cookie') ?? []).find((c) => c.startsWith('cx_refresh='))
    const token = cookie?.slice('cx_refresh='.length).split(';')[0]

    await agree(token).expect(200)
    const session = await testApp.http
      .get('/api/auth/session')
      .set('Cookie', `cx_refresh=${token}`)
      .expect(200)
    expect(session.body).toMatchObject({ status: 'active' })
  })
})

describe('网页写请求的来源校验', () => {
  it('网页写请求的来源校验：重新确认协议只接受自己的地址', async () => {
    await insertUser()
    const token = await newToken()

    await agree(token).set('Origin', SECRETARY_ORIGIN).expect(403)

    expect(await consent()).toEqual(UNCHANGED)
  })
})
