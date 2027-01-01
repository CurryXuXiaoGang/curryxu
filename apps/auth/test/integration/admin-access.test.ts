import { createHash, randomBytes } from 'node:crypto'
import type { Response } from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { SITE_TARGETS } from '../../src/admin/site-targets'
import { AccessTokenService } from '../../src/tokens/access-token.service'
import { OwnerTokenService } from '../../src/tokens/owner-token.service'
import { startTestApp, type TestApp } from './harness'

const OWNER = '1000001'
const OTHER = '1000002'
const PATH = '/api/auth/admin/todo'
const MISSING = '/api/auth/admin/no-such'

let testApp: TestApp

beforeAll(async () => {
  testApp = await startTestApp({ config: { ownerAccountId: OWNER } })
})
afterAll(async () => {
  await testApp?.close()
})
beforeEach(async () => {
  await testApp.dataSource.query('TRUNCATE users CASCADE')
})

async function insertUser(app: TestApp, id: string, status = 1): Promise<void> {
  await app.dataSource.query(
    `INSERT INTO users (id, email, password_hash, terms_version, status)
     VALUES ($1, $2, 'x', $3, $4) ON CONFLICT (id) DO NOTHING`,
    [id, `u${id}@example.com`, LEGAL_VERSION, status],
  )
}

interface SessionOptions {
  mfa?: boolean
  status?: number
  ttlMs?: number
}

// 直接写会话行：这里测的是接口怎么看会话，登录流程另有用例
async function sessionFor(
  id: string,
  { mfa = true, status = 1, ttlMs = 60_000 }: SessionOptions = {},
  app: TestApp = testApp,
): Promise<string> {
  await insertUser(app, id, status)
  const token = randomBytes(32).toString('base64url')
  const now = app.clock.now()
  await app.dataSource.query(
    `INSERT INTO auth_sessions (user_id, token_hash, expires_at, mfa_at) VALUES ($1, $2, $3, $4)`,
    [
      id,
      createHash('sha256').update(token).digest('hex'),
      new Date(now.getTime() + ttlMs),
      mfa ? now : null,
    ],
  )
  return token
}

const cookie = (token: string) => `cx_refresh=${token}`

// Date 随秒变化，其余响应头都要一样
function comparable(res: Response) {
  const headers: Record<string, unknown> = { ...res.headers }
  delete headers.date
  return { status: res.status, headers, text: res.text }
}

type Method = 'get' | 'post' | 'options' | 'put' | 'delete' | 'head' | 'patch'

function call(method: Method, path: string, headers: Record<string, string>, app = testApp) {
  const http = app.http as unknown as Record<
    string,
    (url: string) => ReturnType<TestApp['http']['get']>
  >
  const request =
    method === 'get' || method === 'post' || method === 'options'
      ? http[method](path)
      : http.get(path)
  if (method !== request.method.toLowerCase()) request.method = method.toUpperCase()
  for (const [name, value] of Object.entries(headers)) request.set(name, value)
  return request
}

// 和同样请求一个不存在的接口地址逐字比较
async function expectMissing(
  headers: Record<string, string> = {},
  { method = 'get' as Method, path = PATH, app = testApp } = {},
): Promise<void> {
  const real = comparable(await call(method, path, headers, app))
  const missing = comparable(await call(method, MISSING, headers, app))
  expect(real).toStrictEqual(missing)
  expect(real.status).toBe(404)
  expect(real.headers['set-cookie']).toBeUndefined()
  expect(real.headers['cache-control']).toBe('no-store')
}

describe('后台数据只给过了两步验证的站点所有者', () => {
  it('所有者：200，两块都在，no-store，不写 Cookie', async () => {
    const res = await testApp.http
      .get(PATH)
      .set('Cookie', cookie(await sessionFor(OWNER)))
      .expect(200)
    expect(Object.keys(res.body as object).sort()).toEqual(['blog', 'secretary'])
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.headers['set-cookie']).toBeUndefined()
  })

  it('没登录', async () => {
    await expectMissing()
  })

  it('过了两步验证的普通用户', async () => {
    await expectMissing({ Cookie: cookie(await sessionFor(OTHER)) })
  })

  it('没过两步验证的普通用户：不提示两步验证', async () => {
    await expectMissing({ Cookie: cookie(await sessionFor(OTHER, { mfa: false })) })
  })

  it('过期的会话', async () => {
    await expectMissing({ Cookie: cookie(await sessionFor(OWNER, { ttlMs: -1 })) })
  })

  it('账号停用', async () => {
    await expectMissing({ Cookie: cookie(await sessionFor(OWNER, { status: 0 })) })
  })

  it('已退出的会话', async () => {
    const token = await sessionFor(OWNER)
    await testApp.http.post('/api/auth/logout').set('Cookie', cookie(token)).expect(200)
    await expectMissing({ Cookie: cookie(token) })
  })

  it.each([
    ['编出来的', 'not-a-session'],
    ['坏的百分号编码', '%E0%A4%A'],
    ['空的', ''],
  ])('%s Cookie', async (_name, token) => {
    await expectMissing({ Cookie: cookie(token) })
  })

  it('拿所有者的访问令牌来，不带会话 Cookie', async () => {
    await insertUser(testApp, OWNER)
    const access = await testApp.app
      .get(AccessTokenService)
      .sign({ id: OWNER, nickname: null, nicknameRev: 0, language: null, languageRev: 0 }, true)
    await expectMissing({ Authorization: `Bearer ${access}`, Cookie: `cx_access=${access}` })
  })

  it('X-Client: app 按没登录：App 请求不读 Cookie', async () => {
    await expectMissing({ Cookie: cookie(await sessionFor(OWNER)), 'X-Client': 'app' })
  })

  it('所有者没过两步验证：403 只说要两步验证', async () => {
    const res = await testApp.http
      .get(PATH)
      .set('Cookie', cookie(await sessionFor(OWNER, { mfa: false })))
      .expect(403)
    expect(res.body).toStrictEqual({
      statusCode: 403,
      message: expect.any(String) as string,
      mfaRequired: true,
    })
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(res.headers['cache-control']).toBe('no-store')
  })

  it.each(['post', 'put', 'patch', 'delete', 'options', 'head'] as const)(
    '别人换 %s 方法也看不出接口在不在',
    async (method) => {
      await expectMissing({}, { method })
      await expectMissing({ Cookie: cookie(await sessionFor(OTHER)) }, { method })
    },
  )

  it.each(['/api/auth/admin/todo/', '/API/Auth/Admin/Todo', '/api/auth/admin/todo?days=7'])(
    '换写法 %s 结果一样',
    async (path) => {
      await expectMissing({}, { path })
      await expectMissing({}, { path, method: 'options' })
    },
  )
})

describe('站点所有者由部署配置指定', () => {
  it('没有配置：登录照常，后台对谁都是 404', async () => {
    const app = await startTestApp()
    try {
      const token = await sessionFor(OWNER, {}, app)
      await expectMissing({ Cookie: cookie(token) }, { app })
      await expectMissing({}, { app, method: 'options' })
      await app.http.get('/api/auth/session').set('Cookie', cookie(token)).expect(200)
    } finally {
      await app.close()
    }
  })
})

describe('问子站的令牌不能当本站的任何令牌用', () => {
  it.each(Object.values(SITE_TARGETS).map((target) => target.audience))(
    '%s：当访问令牌是 401，当会话 Cookie 是 404',
    async (audience) => {
      await insertUser(testApp, OWNER)
      const token = await testApp.app.get(OwnerTokenService).sign(OWNER, audience)

      await testApp.http
        .post('/api/auth/nickname/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({ nickname: '改过的', ifRev: 0 })
        .expect(401)
      await testApp.http
        .post('/api/auth/language/sync')
        .set('Authorization', `Bearer ${token}`)
        .send({ language: 'en', ifRev: 0 })
        .expect(401)
      await expectMissing({ Cookie: cookie(token), Authorization: `Bearer ${token}` })

      const rows = await testApp.dataSource.query<object[]>(
        'SELECT nickname, language FROM users WHERE id = $1',
        [OWNER],
      )
      expect(rows).toEqual([{ nickname: null, language: null }])
    },
  )
})
