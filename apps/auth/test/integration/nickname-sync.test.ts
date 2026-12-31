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
const PATH = '/api/auth/nickname/sync'
const TOKEN_INVALID = { statusCode: 401, message: 'token 无效或已过期' }
const NAME_INVALID = { statusCode: 400, message: '名字需要 1 到 20 个字符，不能包含换行' }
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
  nickname = '小明' as string | null,
  rev = 1,
} = {}): Promise<string> {
  const rows = await testApp.dataSource.query<{ id: string }[]>(
    `INSERT INTO users (email, password_hash, nickname, nickname_rev, terms_version)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [email, passwordHash, nickname, rev, LEGAL_VERSION],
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
function sync(token: string | undefined, body: object, path = PATH) {
  const req = testApp.http.post(path).unset('Origin')
  if (token !== undefined) req.set('Authorization', `Bearer ${token}`)
  return req.send(body)
}

function accounts() {
  return testApp.dataSource.query<{ email: string; nickname: string; nickname_rev: number }[]>(
    'SELECT email, nickname, nickname_rev FROM users ORDER BY email',
  )
}

function fullAccounts() {
  return testApp.dataSource.query<unknown[]>(
    `SELECT email, password_hash, terms_version, terms_agreed_at, status FROM users`,
  )
}

// 改签名中段的字符：末位字符的低位是填充，改了未必影响签名字节
function breakSignature(token: string): string {
  const at = token.length - 20
  return token.slice(0, at) + (token[at] === 'A' ? 'B' : 'A') + token.slice(at + 1)
}

const UNCHANGED = [{ nickname: '小明', nickname_rev: 1 }]

describe('凭访问令牌修改昵称', () => {
  it('凭访问令牌修改昵称：秘书代本人修改', async () => {
    const id = await insertUser()
    await insertUser({ email: BOB, nickname: '小波', rev: 0 })
    const token = await accessToken()
    const before = await fullAccounts()
    const output = captureOutput()

    const res = await sync(token, { nickname: ' 阿明 ', email: 'eve@example.com' }).expect(200)

    const logs = output.lines()
    vi.restoreAllMocks()
    expect(res.body).toStrictEqual({ applied: true, nickname: '阿明', nicknameRev: 2 })
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await fullAccounts()).toEqual(expect.arrayContaining(before))
    expect(await accounts()).toEqual([
      { email: EMAIL, nickname: '阿明', nickname_rev: 2 },
      { email: BOB, nickname: '小波', nickname_rev: 0 },
    ])
    expect(logs).toHaveLength(1)
    expect(JSON.parse(logs[0])).toMatchObject({
      message: { event: 'nickname_changed', userId: id },
      context: 'Account',
    })
    expect(logs[0]).not.toContain('阿明')
    expect(logs[0]).not.toContain(EMAIL)
    expect(logs[0]).not.toContain(token)
  })

  it('凭访问令牌修改昵称：秘书提交相同的昵称', async () => {
    await insertUser({ nickname: '阿明', rev: 2 })

    const res = await sync(await accessToken(), { nickname: '阿明' }).expect(200)

    expect(res.body).toStrictEqual({ applied: true, nickname: '阿明', nicknameRev: 3 })
  })

  it('凭访问令牌修改昵称：条件不满足时不写', async () => {
    await insertUser()
    const token = await accessToken()
    const output = captureOutput()

    const res = await sync(token, { nickname: '旧名', ifRev: 0 }).expect(200)

    const logs = output.lines()
    vi.restoreAllMocks()
    expect(res.body).toStrictEqual({ applied: false, nickname: '小明', nicknameRev: 1 })
    expect(await accounts()).toMatchObject(UNCHANGED)
    expect(logs).toHaveLength(0)
  })

  it('凭访问令牌修改昵称：条件不满足时不写，当前昵称为空回 null', async () => {
    await insertUser({ nickname: null })

    const res = await sync(await accessToken(), { nickname: '旧名', ifRev: 0 }).expect(200)

    expect(res.body).toStrictEqual({ applied: false, nickname: null, nicknameRev: 1 })
  })

  it('凭访问令牌修改昵称：条件不满足时不写，超出整数列范围的 ifRev', async () => {
    await insertUser()

    const res = await sync(await accessToken(), { nickname: '旧名', ifRev: 2 ** 31 }).expect(200)

    expect(res.body).toStrictEqual({ applied: false, nickname: '小明', nicknameRev: 1 })
  })

  it('凭访问令牌修改昵称：两个并发 ifRev 0 只写一次', async () => {
    await insertUser({ rev: 0 })
    const token = await accessToken()
    const update = hold(testApp.app.get(UserRepository), 'updateNickname', 2)

    const pending = Promise.all([
      sync(token, { nickname: '甲', ifRev: 0 }),
      sync(token, { nickname: '乙', ifRev: 0 }),
    ])
    await update.reached
    update.release()
    const bodies = (await pending).map(
      (res) => res.body as { applied: boolean; nickname: string; nicknameRev: number },
    )

    const [account] = await accounts()
    expect(bodies.map((body) => body.applied).sort()).toEqual([false, true])
    expect(account.nickname_rev).toBe(1)
    for (const body of bodies) {
      expect(body).toMatchObject({ nickname: account.nickname, nicknameRev: 1 })
    }
  })

  it.each([-1, 1.5, '1', null, true, 2 ** 53])(
    '凭访问令牌修改昵称：ifRev 不是非负整数（%s）',
    async (ifRev) => {
      await insertUser()

      const res = await sync(await accessToken(), { nickname: '阿明', ifRev }).expect(400)

      expect(res.body).toEqual(REQUEST_INVALID)
      expect(await accounts()).toMatchObject(UNCHANGED)
    },
  )

  it.each([
    ['中文', undefined, NAME_INVALID.message],
    ['英文', 'en-US,en;q=0.9', "Names must be 1 to 20 characters and can't contain line breaks"],
  ])('凭访问令牌修改昵称：不合规的昵称提示用%s', async (_name, language, message) => {
    await insertUser()
    const req = sync(await accessToken(), { nickname: '名'.repeat(21) })
    if (language) req.set('Accept-Language', language)

    const res = await req.expect(400)

    expect(res.body).toEqual({ statusCode: 400, message })
    expect(await accounts()).toMatchObject(UNCHANGED)
  })

  it.each<[string, (tokens: { accessToken: string; refreshToken: string }) => object]>([
    ['不带令牌', () => ({})],
    ['签名错误', (t) => ({ Authorization: `Bearer ${breakSignature(t.accessToken)}` })],
    ['只带 cx_access Cookie', (t) => ({ Cookie: `cx_access=${t.accessToken}` })],
    ['只带 cx_refresh Cookie', (t) => ({ Cookie: `cx_refresh=${t.refreshToken}` })],
  ])('凭访问令牌修改昵称：令牌无效或只带 Cookie（%s）', async (_name, headers) => {
    await insertUser()
    const tokens = await login()

    const res = await sync(undefined, { nickname: '阿明' })
      .set(headers(tokens) as Record<string, string>)
      .expect(401)

    expect(res.body).toEqual(TOKEN_INVALID)
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await accounts()).toMatchObject(UNCHANGED)
  })

  it('凭访问令牌修改昵称：令牌无效或只带 Cookie（过期超过 30 秒）', async () => {
    await insertUser()
    const token = await accessToken()
    testApp.clock.advance((900 + 31) * 1000)

    const res = await sync(token, { nickname: '阿明' }).expect(401)

    expect(res.body).toEqual(TOKEN_INVALID)
    expect(await accounts()).toMatchObject(UNCHANGED)
  })

  it.each(['mysecretary-events', 'blog-events'])(
    '凭访问令牌修改昵称：令牌无效或只带 Cookie（受众为 %s）',
    async (audience) => {
      const id = await insertUser()
      const token = await testApp.app
        .get(EventTokenService)
        .sign({ id: '11111111-1111-4111-8111-111111111111', userId: id }, audience)

      const res = await sync(token, { nickname: '阿明' }).expect(401)

      expect(res.body).toEqual(TOKEN_INVALID)
      expect(await accounts()).toMatchObject(UNCHANGED)
    },
  )

  it.each([
    ['账号已注销', 'DELETE FROM users'],
    ['账号已封禁', 'UPDATE users SET status = 3'],
  ])('凭访问令牌修改昵称：令牌无效或只带 Cookie（%s）', async (_name, sql) => {
    await insertUser()
    const token = await accessToken()
    await testApp.dataSource.query(sql)
    const before = await accounts()

    const res = await sync(token, { nickname: '阿明' }).expect(401)

    expect(res.body).toEqual(TOKEN_INVALID)
    expect(await accounts()).toEqual(before)
  })

  it.each([undefined, 1])(
    '凭访问令牌修改昵称：认证之后、写入之前账号被封禁（ifRev %s）',
    async (ifRev) => {
      await insertUser()
      const token = await accessToken()
      const update = hold(testApp.app.get(UserRepository), 'updateNickname')

      const pending = Promise.resolve(sync(token, { nickname: '阿明', ifRev }))
      await update.reached
      await testApp.dataSource.query('UPDATE users SET status = 3')
      update.release()
      const res = await pending

      expect(res.status).toBe(401)
      expect(res.body).toEqual(TOKEN_INVALID)
      expect(await accounts()).toMatchObject(UNCHANGED)
    },
  )

  it('凭访问令牌修改昵称：先认证后校验', async () => {
    await insertUser()

    const res = await sync('forged', { nickname: '  ', ifRev: -1 }).expect(401)

    expect(res.body).toEqual(TOKEN_INVALID)
  })

  it.each([undefined, 'https://evil.example', 'http://localhost:3001'])(
    '网页写请求的来源校验：同步接口不查 Origin 也不开跨域（%s）',
    async (origin) => {
      await insertUser()
      const req = sync(await accessToken(), { nickname: '阿明' })
      if (origin) req.set('Origin', origin)

      const res = await req.expect(200)

      expect(res.headers['access-control-allow-origin']).toBeUndefined()
    },
  )

  it('网页写请求的来源校验：同步接口路径忽略大小写与结尾斜杠', async () => {
    await insertUser()

    const res = await sync(await accessToken(), { nickname: '阿明' }, '/API/auth/nickname/sync/')
      .set('Origin', 'https://evil.example')
      .expect(200)

    expect(res.body).toStrictEqual({ applied: true, nickname: '阿明', nicknameRev: 2 })
    expect(res.headers['access-control-allow-origin']).toBeUndefined()
  })
})
