import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { hashPassword } from '../../src/auth/password.util'
import { EventTokenService } from '../../src/tokens/event-token.service'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const PASSWORD = 'Passw0rd1'
const TERMS = LEGAL_VERSION
const OLD_TERMS = '2026-01-01'
const AGREED_AT = new Date('2026-01-02T00:00:00Z')
const UNCHANGED = { version: OLD_TERMS, agreedAt: AGREED_AT.getTime() }
const TOKEN_INVALID = { statusCode: 401, message: 'token 无效或已过期' }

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

async function accessToken(email = EMAIL): Promise<string> {
  const res = await testApp.http
    .post('/api/auth/login')
    .set('X-Client', 'app')
    .send({ email, password: PASSWORD })
    .expect(200)
  return (res.body as { accessToken: string }).accessToken
}

function agree(authorization?: string, body: object = { version: TERMS }) {
  const req = testApp.http.post('/api/legal/agree').set('X-Client', 'app')
  if (authorization !== undefined) req.set('Authorization', authorization)
  return req.send(body)
}

async function consent(email = EMAIL) {
  const rows = await testApp.dataSource.query<{ terms_version: string; terms_agreed_at: Date }[]>(
    'SELECT terms_version, terms_agreed_at FROM users WHERE email = $1',
    [email],
  )
  return { version: rows[0].terms_version, agreedAt: rows[0].terms_agreed_at.getTime() }
}

// 改签名中段的字符：末位字符的低位是填充，改了未必影响签名字节
function breakSignature(token: string): string {
  const at = token.length - 20
  return token.slice(0, at) + (token[at] === 'A' ? 'B' : 'A') + token.slice(at + 1)
}

describe('App 确认新版协议', () => {
  it('App 确认新版协议：同意后网页也视为已同意', async () => {
    await insertUser()
    await insertUser({ email: 'bob@example.com' })
    const token = await accessToken()

    const res = await agree(`Bearer ${token}`).expect(200)

    expect(res.body).toEqual({ success: true })
    expect(await consent()).toEqual({ version: TERMS, agreedAt: testApp.clock.now().getTime() })
    expect(await consent('bob@example.com')).toEqual(UNCHANGED)
    const web = await testApp.http
      .post('/api/auth/login')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200)
    expect(web.body).toEqual({ status: 'active' })
  })

  it.each<[string, (token: string) => string | undefined]>([
    ['不带令牌', () => undefined],
    ['只有 Bearer', () => 'Bearer'],
    ['令牌为空', () => 'Bearer '],
    ['签名错误', (token) => `Bearer ${breakSignature(token)}`],
  ])('App 确认新版协议：令牌无效，%s', async (_name, header) => {
    await insertUser()
    const token = await accessToken()

    const res = await agree(header(token)).expect(401)

    expect(res.body).toEqual(TOKEN_INVALID)
    expect(await consent()).toEqual(UNCHANGED)
  })

  it('App 确认新版协议：令牌无效，只带 cx_access Cookie', async () => {
    await insertUser()
    const token = await accessToken()

    const res = await agree().set('Cookie', `cx_access=${token}`).expect(401)

    expect(res.body).toEqual(TOKEN_INVALID)
    expect(await consent()).toEqual(UNCHANGED)
  })

  it('App 确认新版协议：令牌无效，过期超过 30 秒', async () => {
    await insertUser()
    const token = await accessToken()
    testApp.clock.advance((900 + 31) * 1000)

    const res = await agree(`Bearer ${token}`).expect(401)

    expect(res.body).toEqual(TOKEN_INVALID)
    expect(await consent()).toEqual(UNCHANGED)
  })

  it.each([TERMS, OLD_TERMS])(
    'App 确认新版协议：令牌无效，账号已注销（version %s）',
    async (version) => {
      await insertUser()
      const token = await accessToken()
      await testApp.dataSource.query('DELETE FROM users WHERE email = $1', [EMAIL])

      const res = await agree(`Bearer ${token}`, { version }).expect(401)

      expect(res.body).toEqual(TOKEN_INVALID)
    },
  )

  it('App 确认新版协议：令牌无效，账号已封禁', async () => {
    await insertUser()
    const token = await accessToken()
    await testApp.dataSource.query('UPDATE users SET status = 3 WHERE email = $1', [EMAIL])

    const res = await agree(`Bearer ${token}`).expect(401)

    expect(res.body).toEqual(TOKEN_INVALID)
    expect(await consent()).toEqual(UNCHANGED)
  })

  it.each([
    ['是旧版本', { version: OLD_TERMS }],
    ['缺失', {}],
  ])('App 确认新版协议：版本号不对，version %s', async (_name, body) => {
    await insertUser()
    const token = await accessToken()

    const res = await agree(`Bearer ${token}`, body).expect(400)

    expect(res.body).toEqual({ statusCode: 400, message: '请先阅读并同意最新版用户协议' })
    expect(await consent()).toEqual(UNCHANGED)
  })

  it('App 确认新版协议：重复同意保留原同意时间', async () => {
    await insertUser({ terms: TERMS })
    const token = await accessToken()
    testApp.clock.advance(60_000)

    const res = await agree(`Bearer ${token}`).expect(200)

    expect(res.body).toEqual({ success: true })
    expect(await consent()).toEqual({ version: TERMS, agreedAt: AGREED_AT.getTime() })
  })
})

describe('通知令牌与访问令牌互不通用', () => {
  it.each(['mysecretary-events', 'blog-events'])(
    '通知令牌与访问令牌互不通用：事件令牌不能当访问令牌（%s）',
    async (audience) => {
      await insertUser()
      const [user] = await testApp.dataSource.query<{ id: string }[]>(
        'SELECT id FROM users WHERE email = $1',
        [EMAIL],
      )
      const token = await testApp.app
        .get(EventTokenService)
        .sign({ id: '11111111-1111-4111-8111-111111111111', userId: user.id }, audience)

      const res = await agree(`Bearer ${token}`).expect(401)

      expect(res.body).toEqual(TOKEN_INVALID)
      expect(await consent()).toEqual(UNCHANGED)
    },
  )
})
