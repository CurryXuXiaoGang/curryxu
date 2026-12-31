import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { hashPassword } from '../../src/auth/password.util'
import { UserRepository } from '../../src/auth/user.repository'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { EventTokenService } from '../../src/tokens/event-token.service'
import { captureOutput } from '../capture-output'
import { hold, releaseHolds } from './gate'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const BOB = 'bob@example.com'
const PASSWORD = 'Passw0rd1'
const PATH = '/api/auth/language/sync'
const OLD_TERMS = '2026-01-01'
const TOKEN_INVALID = { statusCode: 401, message: 'token 无效或已过期' }
const REQUEST_INVALID = { statusCode: 400, message: '请求格式不正确' }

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
  releaseHolds()
  vi.restoreAllMocks()
})

async function insertUser({
  email = EMAIL,
  language = null as 'zh' | 'en' | null,
  rev = 0,
  terms = LEGAL_VERSION,
} = {}): Promise<string> {
  const rows = await testApp.dataSource.query<{ id: string }[]>(
    `INSERT INTO users (email, password_hash, nickname, language, language_rev, terms_version)
     VALUES ($1, $2, '小艾', $3, $4, $5) RETURNING id`,
    [email, passwordHash, language, rev, terms],
  )
  return rows[0].id
}

async function login(email = EMAIL): Promise<{ accessToken: string; refreshToken: string }> {
  const res = await testApp.http
    .post('/api/auth/login')
    .set('X-Client', 'app')
    .send({ email, password: PASSWORD })
    .expect(200)
  return res.body as { accessToken: string; refreshToken: string }
}

async function accessToken(email = EMAIL): Promise<string> {
  return (await login(email)).accessToken
}

// 秘书是服务器调用：不带 Origin，也不带 X-Client
function sync(token: string | undefined, body: object | string) {
  const req = testApp.http.post(PATH).unset('Origin')
  if (token !== undefined) req.set('Authorization', `Bearer ${token}`)
  return req.send(body)
}

function accounts() {
  return testApp.dataSource.query<
    { email: string; language: string | null; language_rev: number }[]
  >('SELECT email, language, language_rev FROM users ORDER BY email')
}

const UNCHANGED = [{ email: EMAIL, language: 'en', language_rev: 1 }]

describe('凭访问令牌保存账号语言', () => {
  it('凭访问令牌保存账号语言：直接写与条件写', async () => {
    const id = await insertUser({ terms: OLD_TERMS })
    await insertUser({ email: BOB })
    const token = await accessToken()
    const output = captureOutput()

    const first = await sync(token, { language: 'en', ifRev: 0, email: BOB }).expect(200)
    const second = await sync(token, { language: 'zh', ifRev: 0 }).expect(200)

    const logs = output.lines()
    vi.restoreAllMocks()
    expect(first.body).toStrictEqual({ applied: true, language: 'en', languageRev: 1 })
    expect(second.body).toStrictEqual({ applied: false, language: 'en', languageRev: 1 })
    expect(first.headers['set-cookie']).toBeUndefined()
    expect(second.headers['set-cookie']).toBeUndefined()
    expect(await accounts()).toEqual([
      { email: EMAIL, language: 'en', language_rev: 1 },
      { email: BOB, language: null, language_rev: 0 },
    ])
    // 只有写成功的那次记日志
    expect(logs).toHaveLength(1)
    expect(JSON.parse(logs[0])).toMatchObject({
      message: { event: 'language_changed', userId: id },
      context: 'Account',
    })
    expect(logs[0]).not.toContain('"en"')
    expect(logs[0]).not.toContain(EMAIL)
    expect(logs[0]).not.toContain(token)
  })

  it('凭访问令牌保存账号语言：直接写与条件写（没记过语言时条件不符回 null）', async () => {
    await insertUser()

    const res = await sync(await accessToken(), { language: 'en', ifRev: 1 }).expect(200)

    expect(res.body).toStrictEqual({ applied: false, language: null, languageRev: 0 })
  })

  it('凭访问令牌保存账号语言：直接写与条件写（两个并发的同一 ifRev 只写一次）', async () => {
    await insertUser({ language: 'en', rev: 1 })
    const token = await accessToken()
    const update = hold(testApp.app.get(UserRepository), 'updateLanguage', 2)

    const pending = Promise.all([
      sync(token, { language: 'zh', ifRev: 1 }),
      sync(token, { language: 'en', ifRev: 1 }),
    ])
    await update.reached
    update.release()
    const bodies = (await pending).map(
      (res) => res.body as { applied: boolean; language: string; languageRev: number },
    )

    const [account] = await accounts()
    expect(bodies.map((body) => body.applied).sort()).toEqual([false, true])
    expect(account.language_rev).toBe(2)
    for (const body of bodies) {
      expect(body).toMatchObject({ language: account.language, languageRev: 2 })
    }
  })

  it.each<[string, (tokens: { accessToken: string; refreshToken: string }) => object]>([
    ['不带令牌', () => ({})],
    ['只带 cx_access Cookie', (t) => ({ Cookie: `cx_access=${t.accessToken}` })],
    ['只带 cx_refresh Cookie', (t) => ({ Cookie: `cx_refresh=${t.refreshToken}` })],
  ])('凭访问令牌保存账号语言：按顺序拒绝（%s）', async (_name, headers) => {
    await insertUser({ language: 'en', rev: 1 })
    const tokens = await login()

    const res = await sync(undefined, { language: 'zh' })
      .set(headers(tokens) as Record<string, string>)
      .expect(401)

    expect(res.body).toEqual(TOKEN_INVALID)
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await accounts()).toEqual(UNCHANGED)
  })

  it('凭访问令牌保存账号语言：按顺序拒绝（令牌已过期）', async () => {
    await insertUser({ language: 'en', rev: 1 })
    const token = await accessToken()
    testApp.clock.advance((900 + 31) * 1000)

    const res = await sync(token, { language: 'zh' }).expect(401)

    expect(res.body).toEqual(TOKEN_INVALID)
    expect(await accounts()).toEqual(UNCHANGED)
  })

  it('凭访问令牌保存账号语言：按顺序拒绝（账号已注销）', async () => {
    await insertUser({ language: 'en', rev: 1 })
    const token = await accessToken()
    await testApp.dataSource.query('DELETE FROM users')

    const res = await sync(token, { language: 'zh' }).expect(401)

    expect(res.body).toEqual(TOKEN_INVALID)
  })

  it.each(['mysecretary-events', 'blog-events'])(
    '凭访问令牌保存账号语言：按顺序拒绝（注销通知令牌 %s）',
    async (audience) => {
      const id = await insertUser({ language: 'en', rev: 1 })
      const token = await testApp.app
        .get(EventTokenService)
        .sign({ id: '11111111-1111-4111-8111-111111111111', userId: id }, audience)

      const res = await sync(token, { language: 'zh' }).expect(401)

      expect(res.body).toEqual(TOKEN_INVALID)
      expect(await accounts()).toEqual(UNCHANGED)
    },
  )

  it('凭访问令牌保存账号语言：按顺序拒绝（先认证后校验）', async () => {
    const res = await sync('forged', { language: 'fr', ifRev: -1 }).expect(401)

    expect(res.body).toEqual(TOKEN_INVALID)
  })

  it.each([
    ['fr', { language: 'fr' }],
    ['缺语言', {}],
    ['ifRev null', { language: 'zh', ifRev: null }],
    ['ifRev 字符串', { language: 'zh', ifRev: '1' }],
    ['ifRev -1', { language: 'zh', ifRev: -1 }],
    ['ifRev 1.5', { language: 'zh', ifRev: 1.5 }],
    ['ifRev 2 ** 53', { language: 'zh', ifRev: 2 ** 53 }],
  ])('凭访问令牌保存账号语言：按顺序拒绝（%s）', async (_name, body) => {
    await insertUser({ language: 'en', rev: 1 })

    const res = await sync(await accessToken(), body).expect(400)

    expect(res.body).toEqual(REQUEST_INVALID)
    expect(await accounts()).toEqual(UNCHANGED)
  })

  it('凭访问令牌保存账号语言：请求体不是合法 JSON', async () => {
    await insertUser({ language: 'en', rev: 1 })

    const res = await sync(await accessToken(), '{"language":')
      .set('Content-Type', 'application/json')
      .expect(400)

    expect(res.body).toEqual(REQUEST_INVALID)
    expect(await accounts()).toEqual(UNCHANGED)
  })

  it.each([undefined, 1])(
    '凭访问令牌保存账号语言：认证之后、写入之前账号被封禁（ifRev %s）',
    async (ifRev) => {
      await insertUser({ language: 'en', rev: 1 })
      const token = await accessToken()
      const update = hold(testApp.app.get(UserRepository), 'updateLanguage')

      const pending = Promise.resolve(sync(token, { language: 'zh', ifRev }))
      await update.reached
      await testApp.dataSource.query('UPDATE users SET status = 3')
      update.release()
      const res = await pending

      expect(res.status).toBe(401)
      expect(res.body).toEqual(TOKEN_INVALID)
      expect(await accounts()).toEqual(UNCHANGED)
    },
  )
})

describe('账号语言的更新计数', () => {
  it('账号语言的更新计数：两个接口和同样的值', async () => {
    await insertUser({ language: 'en', rev: 1 })
    const tokens = await login()

    await testApp.http
      .post('/api/auth/language')
      .set('Cookie', `cx_refresh=${tokens.refreshToken}`)
      .send({ language: 'en' })
      .expect(200)
    expect(await accounts()).toEqual([{ email: EMAIL, language: 'en', language_rev: 2 }])
    const res = await sync(tokens.accessToken, { language: 'zh' }).expect(200)

    expect(res.body).toStrictEqual({ applied: true, language: 'zh', languageRev: 3 })
    expect(await accounts()).toEqual([{ email: EMAIL, language: 'zh', language_rev: 3 }])
  })
})
