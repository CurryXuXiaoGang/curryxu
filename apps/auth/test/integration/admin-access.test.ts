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
const MISSING = '/api/auth/admin/no-such'

interface Endpoint {
  name: string
  method: 'get' | 'post'
  path: string
  body?: object
}

// 后台的每个接口都要过同一套打不开的办法
const ENDPOINTS: Endpoint[] = [
  { name: 'todo', method: 'get', path: '/api/auth/admin/todo' },
  { name: 'overview', method: 'get', path: '/api/auth/admin/overview' },
  { name: 'users', method: 'get', path: '/api/auth/admin/users' },
  { name: 'user', method: 'post', path: '/api/auth/admin/user', body: { id: OWNER } },
]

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

interface Target {
  method?: Method
  path: string
  /** 字符串按原样发出，用来发坏掉的正文 */
  body?: object | string
  app?: TestApp
  /** 去掉 harness 默认带的 Origin */
  noOrigin?: boolean
}

// 同样的请求分别发给这个接口和一个不存在的接口地址
async function bothSides(
  headers: Record<string, string>,
  { method = 'get', path, body, app = testApp, noOrigin = false }: Target,
) {
  const send = async (url: string) => {
    const request = call(method, url, headers, app)
    if (noOrigin) request.unset('Origin')
    if (typeof body === 'string') request.set('Content-Type', 'application/json')
    return comparable(await (body === undefined ? request : request.send(body)))
  }
  const query = path.indexOf('?')
  return {
    real: await send(path),
    missing: await send(query < 0 ? MISSING : MISSING + path.slice(query)),
  }
}

// 和同样请求一个不存在的接口地址逐字比较
async function expectMissing(headers: Record<string, string>, target: Target): Promise<void> {
  const { real, missing } = await bothSides(headers, target)
  expect(real).toStrictEqual(missing)
  expect(real.status).toBe(404)
  expect(real.headers['set-cookie']).toBeUndefined()
  expect(real.headers['cache-control']).toBe('no-store')
}

function send(endpoint: Endpoint, token: string) {
  const request = call(endpoint.method, endpoint.path, { Cookie: cookie(token) })
  return endpoint.body ? request.send(endpoint.body) : request
}

describe.each(ENDPOINTS)('后台数据只给过了两步验证的站点所有者：$name', (endpoint) => {
  const { method, path, body } = endpoint
  const missing = (headers: Record<string, string> = {}) =>
    expectMissing(headers, { method, path, body })

  it('所有者：200，no-store，不写 Cookie', async () => {
    const res = await send(endpoint, await sessionFor(OWNER)).expect(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.headers['set-cookie']).toBeUndefined()
  })

  it('没登录', async () => {
    await missing()
  })

  it('过了两步验证的普通用户', async () => {
    await missing({ Cookie: cookie(await sessionFor(OTHER)) })
  })

  it('没过两步验证的普通用户：不提示两步验证', async () => {
    await missing({ Cookie: cookie(await sessionFor(OTHER, { mfa: false })) })
  })

  it('过期的会话', async () => {
    await missing({ Cookie: cookie(await sessionFor(OWNER, { ttlMs: -1 })) })
  })

  it('账号停用', async () => {
    await missing({ Cookie: cookie(await sessionFor(OWNER, { status: 0 })) })
  })

  it('已退出的会话', async () => {
    const token = await sessionFor(OWNER)
    await testApp.http.post('/api/auth/logout').set('Cookie', cookie(token)).expect(200)
    await missing({ Cookie: cookie(token) })
  })

  it.each([
    ['编出来的', 'not-a-session'],
    ['坏的百分号编码', '%E0%A4%A'],
    ['空的', ''],
  ])('%s Cookie', async (_name, token) => {
    await missing({ Cookie: cookie(token) })
  })

  it('拿所有者的访问令牌来，不带会话 Cookie', async () => {
    await insertUser(testApp, OWNER)
    const access = await testApp.app
      .get(AccessTokenService)
      .sign({ id: OWNER, nickname: null, nicknameRev: 0, language: null, languageRev: 0 }, true)
    await missing({ Authorization: `Bearer ${access}`, Cookie: `cx_access=${access}` })
  })

  it('X-Client: app 按没登录：App 请求不读 Cookie', async () => {
    await missing({ Cookie: cookie(await sessionFor(OWNER)), 'X-Client': 'app' })
  })

  it('所有者没过两步验证：403 只说要两步验证', async () => {
    const res = await send(endpoint, await sessionFor(OWNER, { mfa: false })).expect(403)
    expect(res.body).toStrictEqual({
      statusCode: 403,
      message: '请求格式不正确',
      mfaRequired: true,
    })
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(res.headers['cache-control']).toBe('no-store')
  })

  // 接口自己的方法在上面各条里测过
  const others = (['get', 'post', 'put', 'patch', 'delete', 'options', 'head'] as const).filter(
    (other) => other !== method && !(method === 'get' && other === 'head'),
  )

  it.each([...others, ...(method === 'get' ? (['head'] as const) : [])])(
    '别人换 %s 方法也看不出接口在不在',
    async (other) => {
      await expectMissing({}, { method: other, path })
      await expectMissing({ Cookie: cookie(await sessionFor(OTHER)) }, { method: other, path })
    },
  )

  it.each([`${path}/`, path.toUpperCase(), `${path}?days=7`])(
    '换写法 %s 结果一样',
    async (variant) => {
      await expectMissing({}, { method, path: variant, body })
      await expectMissing({}, { method: 'options', path: variant })
    },
  )
})

const BAD_QUERIES = [
  '/api/auth/admin/overview?days=14',
  '/api/auth/admin/overview?days=',
  '/api/auth/admin/overview?days=7&days=30',
  '/api/auth/admin/users?page=0',
  '/api/auth/admin/users?page=abc',
  '/api/auth/admin/users?page=1&page=2',
]

const USER_PATH = '/api/auth/admin/user'
const BAD_BODIES: [string, object | undefined][] = [
  ['不是数字', { id: 'abc' }],
  ['零', { id: '0' }],
  ['数字类型', { id: 1000001 }],
  ['数组', { id: ['1000001'] }],
  ['没有 id', {}],
  ['正文是数组', ['1000001']],
  ['没有正文', undefined],
]

describe('参数不合格时拒绝', () => {
  const rejected = { statusCode: 400, message: '请求格式不正确' }

  it.each(BAD_QUERIES)('别人带坏参数 %s：和不存在的接口一样', async (path) => {
    await expectMissing({}, { path })
    await expectMissing({ Cookie: cookie(await sessionFor(OTHER)) }, { path })
  })

  it.each(BAD_BODIES)('别人带坏的账号编号（%s）：和不存在的接口一样', async (_name, body) => {
    const target = { method: 'post' as const, path: USER_PATH, body }
    await expectMissing({}, target)
    await expectMissing({ Cookie: cookie(await sessionFor(OTHER)) }, target)
  })

  // 这三种在进接口之前就被挡下，只要求两边应答相同
  it.each<[string, number, Partial<Target>]>([
    ['不带 Origin', 403, { body: { id: OWNER }, noOrigin: true }],
    ['坏掉的 JSON', 400, { body: '{' }],
    ['超大的正文', 413, { body: { id: 'x'.repeat(200_000) } }],
  ])('别人 %s：两边都是 %i', async (_name, status, extra) => {
    const target = { method: 'post' as const, path: USER_PATH, ...extra }
    const other = { Cookie: cookie(await sessionFor(OTHER)) }
    for (const headers of [{}, other] as Record<string, string>[]) {
      const { real, missing } = await bothSides(headers, target)
      expect(real).toStrictEqual(missing)
      expect(real.status).toBe(status)
    }
  })

  it.each(BAD_QUERIES)('所有者 %s：400', async (path) => {
    const res = await testApp.http
      .get(path)
      .set('Cookie', cookie(await sessionFor(OWNER)))
      .expect(400)
    expect(res.body).toStrictEqual(rejected)
  })

  it.each(BAD_BODIES)('所有者带坏的账号编号（%s）：400', async (_name, body) => {
    const request = testApp.http.post(USER_PATH).set('Cookie', cookie(await sessionFor(OWNER)))
    const res = await (body === undefined ? request : request.send(body)).expect(400)
    expect(res.body).toStrictEqual(rejected)
  })

  it('超过 int8 上限的编号：按没有这个账号 404', async () => {
    await testApp.http
      .post(USER_PATH)
      .set('Cookie', cookie(await sessionFor(OWNER)))
      .send({ id: '9999999999999999999' })
      .expect(404)
  })
})

describe('站点所有者由部署配置指定', () => {
  it('没有配置：登录照常，后台对谁都是 404', async () => {
    const app = await startTestApp()
    try {
      const token = await sessionFor(OWNER, {}, app)
      for (const { method, path, body } of ENDPOINTS) {
        await expectMissing({ Cookie: cookie(token) }, { method, path, body, app })
        await expectMissing({}, { app, method: 'options', path })
      }
      await app.http.get('/api/auth/session').set('Cookie', cookie(token)).expect(200)
    } finally {
      await app.close()
    }
  })
})

describe('会话查询标出站点所有者', () => {
  async function sessionBody(token: string | undefined, app = testApp) {
    const request = app.http.get('/api/auth/session')
    const res = await (token === undefined ? request : request.set('Cookie', cookie(token))).expect(
      200,
    )
    return res.body as Record<string, unknown>
  }

  it.each([
    ['过了两步验证', true, LEGAL_VERSION],
    ['没过两步验证', false, LEGAL_VERSION],
    ['需要同意协议', true, '2026-01-01'],
  ])('所有者（%s）：owner 为 true', async (_name, mfa, terms) => {
    const token = await sessionFor(OWNER, { mfa })
    await testApp.dataSource.query('UPDATE users SET terms_version = $1 WHERE id = $2', [
      terms,
      OWNER,
    ])
    expect(await sessionBody(token)).toMatchObject({ owner: true, mfa })
  })

  it('别人与没有配置：普通用户的回复里没有 owner', async () => {
    const body = await sessionBody(await sessionFor(OTHER))
    expect(Object.keys(body)).toEqual(['status', 'user', 'totpEnabled', 'mfa'])
  })

  it('别人与没有配置：没登录的回复里没有 owner', async () => {
    expect(await sessionBody(undefined)).toStrictEqual({ status: 'anonymous' })
  })

  it('别人与没有配置：部署时没有指定所有者', async () => {
    const app = await startTestApp()
    try {
      const body = await sessionBody(await sessionFor(OWNER, {}, app), app)
      expect(body.status).toBe('active')
      expect(body).not.toHaveProperty('owner')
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
      for (const { method, path, body } of ENDPOINTS) {
        const headers = { Cookie: cookie(token), Authorization: `Bearer ${token}` }
        await expectMissing(headers, { method, path, body })
      }

      const rows = await testApp.dataSource.query<object[]>(
        'SELECT nickname, language FROM users WHERE id = $1',
        [OWNER],
      )
      expect(rows).toEqual([{ nickname: null, language: null }])
    },
  )
})
