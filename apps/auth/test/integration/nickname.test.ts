import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { hashPassword } from '../../src/auth/password.util'
import { UserRepository } from '../../src/auth/user.repository'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { captureOutput } from '../capture-output'
import { hold, releaseHolds } from './gate'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const BOB = 'bob@example.com'
const PASSWORD = 'Passw0rd1'
const SITE = 'http://localhost:5174'
const SECRETARY = 'http://localhost:5173'
const BLOG = 'http://localhost:3001'
const OLD_TERMS = '2026-01-01'
const REFRESH_EXPIRED = { statusCode: 401, message: 'refresh token 已过期，请重新登录' }
const NAME_INVALID = { statusCode: 400, message: '名字需要 1 到 20 个字符，不能包含换行' }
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
  releaseHolds()
  vi.restoreAllMocks()
})

async function insertUser({
  email = EMAIL,
  nickname = '小艾',
  rev = 0,
  terms = LEGAL_VERSION,
} = {}): Promise<string> {
  const rows = await testApp.dataSource.query<{ id: string }[]>(
    `INSERT INTO users (email, password_hash, nickname, nickname_rev, terms_version)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [email, passwordHash, nickname, rev, terms],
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
  const req = testApp.http.post('/api/auth/nickname')
  if (token !== undefined) req.set('Cookie', `cx_refresh=${token}`)
  return req.send(body)
}

function accounts() {
  return testApp.dataSource.query<{ email: string; nickname: string; nickname_rev: number }[]>(
    'SELECT email, nickname, nickname_rev FROM users ORDER BY email',
  )
}

function expiries() {
  return testApp.dataSource.query<{ expires_at: Date }[]>(
    'SELECT expires_at FROM auth_sessions ORDER BY id',
  )
}

describe('网页修改昵称', () => {
  it('网页修改昵称：改昵称成功', async () => {
    const id = await insertUser()
    const token = await newToken()
    const before = await expiries()
    testApp.clock.advance(DAY_MS)
    const output = captureOutput()

    const res = await change(token, { nickname: ' 小明 ' }).expect(200)

    const logs = output.lines()
    vi.restoreAllMocks()
    expect(res.body).toStrictEqual({ nickname: '小明', nicknameRev: 1 })
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await expiries()).toEqual(before)
    expect(logs).toHaveLength(1)
    expect(JSON.parse(logs[0])).toMatchObject({
      message: { event: 'nickname_changed', userId: id },
      context: 'Account',
    })
    expect(logs[0]).not.toContain('小明')
    expect(logs[0]).not.toContain(EMAIL)
    expect(logs[0]).not.toContain(token)

    const refreshed = await testApp.http
      .post('/api/auth/refresh')
      .set('X-Client', 'app')
      .send({ refreshToken: token })
      .expect(200)
    const [, payload] = (refreshed.body as { accessToken: string }).accessToken.split('.')
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toMatchObject({
      nickname: '小明',
      nickname_rev: 1,
    })
  })

  it('网页修改昵称：同名再存一次', async () => {
    await insertUser({ nickname: '小明', rev: 1 })

    const res = await change(await newToken(), { nickname: '小明' }).expect(200)

    expect(res.body).toStrictEqual({ nickname: '小明', nicknameRev: 2 })
  })

  it('网页修改昵称：两个并发改名各加一次', async () => {
    await insertUser()
    const token = await newToken()
    const update = hold(testApp.app.get(UserRepository), 'updateNickname', 2)

    const pending = Promise.all([
      change(token, { nickname: '甲' }),
      change(token, { nickname: '乙' }),
    ])
    await update.reached
    update.release()
    const responses = await pending

    expect(
      responses.map((res) => (res.body as { nicknameRev: number }).nicknameRev).sort(),
    ).toEqual([1, 2])
    expect(await accounts()).toMatchObject([{ nickname_rev: 2 }])
  })

  it.each([
    ['空白串', '   '],
    ['21 个字符', '名'.repeat(21)],
    ['含换行的串', '小\n明'],
    ['数字 5', 5],
  ])('网页修改昵称：不合规的昵称（%s）', async (_name, nickname) => {
    await insertUser({ nickname: '小明', rev: 1 })

    const res = await change(await newToken(), { nickname }).expect(400)

    expect(res.body).toEqual(NAME_INVALID)
    expect(await accounts()).toMatchObject([{ nickname: '小明', nickname_rev: 1 }])
  })

  it('网页修改昵称：不合规的昵称之外，20 个字符可以保存', async () => {
    await insertUser()

    await change(await newToken(), { nickname: '名'.repeat(20) }).expect(200)
  })

  it('网页修改昵称：没有会话或协议过期', async () => {
    await insertUser()
    await insertUser({ email: BOB, terms: OLD_TERMS })
    const before = await accounts()

    const anonymous = await change(undefined, { nickname: '小明' }).expect(401)
    const forged = await change('forged', { nickname: '小明' }).expect(401)
    const stale = await change(await newToken(BOB), { nickname: '小明' }).expect(403)

    expect(anonymous.body).toEqual(REFRESH_EXPIRED)
    const cleared = [...(forged.get('Set-Cookie') ?? [])].sort()
    expect(cleared).toHaveLength(2)
    expect(cleared[0]).toMatch(/^cx_access=;/)
    expect(cleared[1]).toMatch(/^cx_refresh=;/)
    expect(stale.body).toEqual({ statusCode: 403, message: '请先阅读并同意最新版用户协议' })
    expect(stale.headers['set-cookie']).toBeUndefined()
    expect(await accounts()).toEqual(before)
  })

  it('网页修改昵称：没有会话时 App 请求不读 Cookie', async () => {
    await insertUser()

    const res = await change(await newToken(), { nickname: '小明' })
      .set('X-Client', 'app')
      .expect(401)

    expect(res.body).toEqual(REFRESH_EXPIRED)
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await accounts()).toMatchObject([{ nickname: '小艾', nickname_rev: 0 }])
  })

  it('网页修改昵称：只改本人', async () => {
    await insertUser()
    const bob = await insertUser({ email: BOB, nickname: '小波' })
    await newToken(BOB)

    await change(await newToken(), {
      nickname: '小明',
      id: bob,
      userId: bob,
      email: 'eve@example.com',
    }).expect(200)

    expect(await accounts()).toEqual([
      { email: EMAIL, nickname: '小明', nickname_rev: 1 },
      { email: BOB, nickname: '小波', nickname_rev: 0 },
    ])
  })

  it('网页修改昵称：给了修改次数时只在相等时写入', async () => {
    const id = await insertUser({ nickname: '小明', rev: 1 })
    const users = testApp.app.get(UserRepository)
    const now = testApp.clock.now()

    expect(await users.updateNickname(id, '旧名', now, 0)).toBeNull()
    expect(await users.updateNickname(id, '阿明', now, 1)).toEqual({
      nickname: '阿明',
      nicknameRev: 2,
    })
  })

  it.each([BLOG, SECRETARY])(
    '网页写请求的来源校验：网页改昵称只接受自己的地址（%s）',
    async (origin) => {
      await insertUser()
      const token = await newToken()

      await change(token, { nickname: '小明' }).set('Origin', origin).expect(403)

      expect(await accounts()).toMatchObject([{ nickname: '小艾', nickname_rev: 0 }])
      await change(token, { nickname: '小明' }).set('Origin', SITE).expect(200)
    },
  )
})
