import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { hashPassword } from '../../src/auth/password.util'
import { forwardedFor, startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const PASSWORD = 'Passw0rd1'
const SITE = 'http://localhost:5174'
const BLOG = 'http://localhost:3001'
const EVIL = 'https://evil.example'
const FORBIDDEN = { statusCode: 403, message: '没有权限' }
const OLD_SECRET = 'old-origin-secret-0123456789abcdef'
const NEW_SECRET = 'new-origin-secret-0123456789abcdef'
const ONLINE = {
  siteOrigin: 'https://curryxu.com',
  secretaryOrigin: 'https://mysecretary.curryxu.com',
  blogOrigin: 'https://blog.curryxu.com',
  cookieDomain: 'curryxu.com',
}

let testApp: TestApp
let online: TestApp
let passwordHash: string

beforeAll(async () => {
  testApp = await startTestApp({ config: { originSecrets: [OLD_SECRET, NEW_SECRET] } })
  online = await startTestApp({ config: ONLINE })
  passwordHash = await hashPassword(PASSWORD)
})
afterAll(async () => {
  await testApp?.close()
  await online?.close()
})
beforeEach(async () => {
  await testApp.dataSource.query('TRUNCATE users CASCADE')
  await testApp.dataSource.query(
    `INSERT INTO users (email, password_hash, terms_version) VALUES ($1, $2, $3)`,
    [EMAIL, passwordHash, LEGAL_VERSION],
  )
})

function login(path = '/api/auth/login') {
  return testApp.http.post(path).send({ email: EMAIL, password: PASSWORD })
}

async function newToken(): Promise<string> {
  const res = await login().set('X-Client', 'app').expect(200)
  return (res.body as { refreshToken: string }).refreshToken
}

function webPost(path: 'refresh' | 'logout', token: string) {
  return testApp.http.post(`/api/auth/${path}`).set('Cookie', `cx_refresh=${token}`)
}

function preflight(app: TestApp, path: string, origin: string) {
  return app.http
    .options(path)
    .set('Origin', origin)
    .set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'content-type')
}

function corsHeaders(res: { headers: Record<string, string> }) {
  return Object.keys(res.headers).filter((name) => name.startsWith('access-control-'))
}

function expectRejected(res: { status: number; body: unknown; headers: Record<string, string> }) {
  expect(res.status).toBe(403)
  expect(res.body).toEqual(FORBIDDEN)
  expect(res.headers['set-cookie']).toBeUndefined()
  expect(res.headers['cache-control']).toBe('no-store')
}

describe('网页写请求的来源校验', () => {
  it('子站可续期但不能登录', async () => {
    const token = await newToken()

    await webPost('refresh', token).set('Origin', BLOG).expect(200)
    expectRejected(await login().set('Origin', BLOG))
  })

  it('缺失或名单外的来源', async () => {
    const token = await newToken()

    expectRejected(await webPost('logout', token).unset('Origin'))
    expectRejected(await webPost('logout', token).set('Origin', EVIL))
    expectRejected(await webPost('logout', token).set('Origin', 'null'))

    await webPost('refresh', token).expect(200)
  })

  it('缺失或名单外的来源：续期不清 Cookie，发码不发信，提示按语言返回', async () => {
    expectRejected(await webPost('refresh', 'forged').set('Origin', EVIL))
    expectRejected(
      await testApp.http
        .post('/api/auth/email/send-code')
        .set('Origin', EVIL)
        .send({ email: EMAIL, purpose: 'reset_password' }),
    )
    expect(testApp.email.sent).toHaveLength(0)

    const en = await login().set('Origin', EVIL).set('Accept-Language', 'en').expect(403)
    expect(en.body).toEqual({ statusCode: 403, message: 'Not allowed' })
  })

  it('缺失或名单外的来源：先于请求体解析', async () => {
    const res = await testApp.http
      .post('/api/auth/login')
      .set('Origin', EVIL)
      .set('Content-Type', 'application/json')
      .send('{')
    expectRejected(res)
  })

  it('子站可续期但不能登录：路径换大小写、加结尾斜杠', async () => {
    expectRejected(await login('/API/auth/login/').set('Origin', BLOG))
    const token = await newToken()
    await webPost('refresh', token).set('Origin', BLOG).expect(200)
    await testApp.http
      .post('/API/Auth/Refresh/')
      .set('Origin', BLOG)
      .set('Cookie', `cx_refresh=${token}`)
      .expect(200)
  })

  it('名单随配置变化', async () => {
    const token = await newToken()

    await webPost('refresh', token).set('Origin', BLOG).expect(200)
    expectRejected(await webPost('refresh', token).set('Origin', 'https://blog.curryxu.com'))
  })

  it('App 不带 Origin', async () => {
    await login().set('X-Client', 'app').unset('Origin').expect(200)
  })

  it('博客不能注销账号', async () => {
    const token = await newToken()

    for (const origin of [BLOG, EVIL]) {
      expectRejected(
        await testApp.http
          .post('/api/auth/account/delete')
          .set('Origin', origin)
          .set('Cookie', `cx_refresh=${token}`),
      )
    }

    await login().expect(200)
    await webPost('refresh', token).expect(200)
  })
})

describe('跨域访问只开放给列明的接口', () => {
  it.each([
    ['/api/auth/language', 'POST'],
    ['/API/Auth/Language/', 'POST'],
    ['/api/auth/signed-in', 'GET'],
  ])('博客的两个语言相关接口：%s 只许 %s', async (path, method) => {
    const res = await preflight(online, path, ONLINE.blogOrigin).expect(204)

    expect(res.headers['access-control-allow-origin']).toBe(ONLINE.blogOrigin)
    expect(res.headers['access-control-allow-credentials']).toBe('true')
    expect(res.headers['access-control-allow-headers']).toBe('Content-Type')
    expect(res.headers['access-control-allow-methods']).toBe(method)
  })

  it('注销接口对秘书开放对博客关闭', async () => {
    const path = '/api/auth/account/delete'

    const allowed = await preflight(online, path, ONLINE.secretaryOrigin).expect(204)
    expect(allowed.headers['access-control-allow-origin']).toBe(ONLINE.secretaryOrigin)
    expect(allowed.headers['access-control-allow-credentials']).toBe('true')
    expect(allowed.headers['access-control-allow-headers']).toBe('Content-Type')

    const blocked = await preflight(online, path, ONLINE.blogOrigin)
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined()
  })

  it.each(['/api/auth/refresh', '/api/auth/logout'])('秘书站的预检：%s', async (path) => {
    const res = await preflight(online, path, ONLINE.secretaryOrigin).expect(204)

    expect(res.headers['access-control-allow-origin']).toBe(ONLINE.secretaryOrigin)
    expect(res.headers['access-control-allow-credentials']).toBe('true')
    expect(res.headers['access-control-allow-headers']).toBe('Content-Type')
    expect(res.headers['access-control-allow-methods']).toBe('POST')
    expect(res.headers.vary).toContain('Origin')
  })

  it('秘书站的预检：实际请求的错误响应同样带许可', async () => {
    const res = await webPost('refresh', 'forged').set('Origin', BLOG).expect(401)

    expect(res.headers['access-control-allow-origin']).toBe(BLOG)
    expect(res.headers['access-control-allow-credentials']).toBe('true')
    expect(res.headers.vary).toContain('Origin')
  })

  it.each([
    ['/api/auth/login', ONLINE.blogOrigin],
    ['/api/auth/refresh', EVIL],
    ['/api/auth/language', ONLINE.secretaryOrigin],
    ['/api/auth/language', EVIL],
    ['/api/auth/language/sync', ONLINE.blogOrigin],
    ['/API/Auth/Language/Sync/', ONLINE.blogOrigin],
  ])('其他接口与名单外来源：%s 来自 %s 的预检', async (path, origin) => {
    const res = await preflight(online, path, origin)

    expect(corsHeaders(res)).toEqual([])
  })

  it('其他接口与名单外来源：自己的站请求其他接口也不带许可头', async () => {
    const res = await login().expect(200)

    expect(corsHeaders(res)).toEqual([])
  })
})

describe('拒绝绕过 CloudFront 的请求', () => {
  it.each([
    ['不带密钥', undefined],
    ['带错误密钥', 'wrong-origin-secret'],
  ])('直连被拒绝：%s', async (_name, secret) => {
    const direct = <T extends ReturnType<TestApp['http']['get']>>(req: T) =>
      secret === undefined ? req.unset('X-Origin-Verify') : req.set('X-Origin-Verify', secret)

    expectRejected(await direct(login()))
    expectRejected(await direct(testApp.http.get('/api/auth/jwks.json')))
    expectRejected(await direct(webPost('logout', 'forged')))
    expectRejected(await direct(preflight(testApp, '/api/auth/refresh', SITE)))
  })

  it('直连被拒绝：不占用限流额度', async () => {
    const visitor = forwardedFor('203.0.113.99')
    for (let i = 0; i < 12; i++) {
      await login().set('X-Forwarded-For', visitor).unset('X-Origin-Verify').expect(403)
    }

    await login().set('X-Forwarded-For', visitor).expect(200)
  })

  it.each(['/API/auth/login', '/api/auth/login/', '/Api/Auth/Jwks.json', '/api/nope'])(
    '直连被拒绝：路径变体 %s',
    async (path) => {
      const req = path.toLowerCase().includes('jwks') ? testApp.http.get(path) : login(path)
      expectRejected(await req.unset('X-Origin-Verify'))
    },
  )

  it('健康检查与换密钥', async () => {
    for (const secret of [OLD_SECRET, NEW_SECRET]) {
      await testApp.http.get('/api/auth/jwks.json').set('X-Origin-Verify', secret).expect(200)
    }
    for (const path of ['/healthz', '/readyz', '/HEALTHZ/']) {
      await testApp.http.get(path).unset('X-Origin-Verify').expect(200)
    }
  })
})
