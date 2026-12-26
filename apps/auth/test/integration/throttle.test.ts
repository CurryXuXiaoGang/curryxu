import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { hashPassword } from '../../src/auth/password.util'
import { forwardedFor, startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const PASSWORD = 'Passw0rd1'
const TOO_MANY = '请求太频繁，请稍后再试'
const LIMITED_PATHS = [
  '/api/auth/email/send-code',
  '/api/auth/register',
  '/api/auth/login',
  '/api/auth/password/reset',
]

let testApp: TestApp
let local: TestApp
let passwordHash: string
let addresses = 0

beforeAll(async () => {
  testApp = await startTestApp()
  local = await startTestApp({ config: { originSecrets: [] } })
  passwordHash = await hashPassword(PASSWORD)
})
afterAll(async () => {
  await testApp?.close()
  await local?.close()
})
beforeEach(async () => {
  await testApp.dataSource.query('TRUNCATE users CASCADE')
  await testApp.dataSource.query(
    `INSERT INTO users (email, password_hash, terms_version) VALUES ($1, $2, $3)`,
    [EMAIL, passwordHash, LEGAL_VERSION],
  )
  testApp.email.reset()
})

// 计数器在进程内、跨用例保留，所以每个用例用自己的访客地址
function newVisitor(): string {
  addresses += 1
  return `198.51.100.${addresses}`
}

// 空请求体会被校验挡下，但限流排在校验前面，照样计数
function post(path: string, forwarded: string) {
  return testApp.http.post(path).set('X-Forwarded-For', forwarded).send({})
}

async function exhaust(forwarded: () => string): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await post(LIMITED_PATHS[i % LIMITED_PATHS.length], forwarded()).expect(400)
  }
}

function expectTooMany(res: { status: number; body: unknown }) {
  expect(res.status).toBe(429)
  const { retryAfterSeconds, ...rest } = res.body as { retryAfterSeconds: number }
  expect(rest).toEqual({ statusCode: 429, message: TOO_MANY })
  expect(Number.isInteger(retryAfterSeconds)).toBe(true)
  expect(retryAfterSeconds).toBeGreaterThan(0)
  expect(retryAfterSeconds).toBeLessThanOrEqual(60)
}

describe('按访客地址限流', () => {
  it('四个接口共用额度', async () => {
    const visitor = forwardedFor(newVisitor())
    await exhaust(() => visitor)

    const res = await post('/api/auth/login', visitor).send({ email: EMAIL, password: PASSWORD })

    expectTooMany(res)
    expect(res.headers['cache-control']).toBe('no-store')
    const en = await post('/api/auth/login', visitor).set('Accept-Language', 'en').expect(429)
    expect((en.body as { message: string }).message).toBe(
      'Too many requests. Please try again later.',
    )
  })

  // 限流组件只读 Date.now()，所以只接管 Date，真实的定时器和网络照常
  it('限流 60 秒后恢复', async () => {
    const visitor = forwardedFor(newVisitor())
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const start = Date.now()
      await exhaust(() => visitor)
      expectTooMany(await post('/api/auth/login', visitor))

      vi.setSystemTime(start + 59_000)
      expectTooMany(await post('/api/auth/login', visitor))

      vi.setSystemTime(start + 61_000)
      await post('/api/auth/login', visitor).expect(400)
    } finally {
      vi.useRealTimers()
    }
  })

  it.each(LIMITED_PATHS)('四个接口共用额度：超额后 %s 返回 429', async (path) => {
    const visitor = forwardedFor(newVisitor())
    await exhaust(() => visitor)

    expectTooMany(await post(path, visitor))
  })

  it('四个接口共用额度：超额的请求到不了发信和登录排队', async () => {
    const visitor = forwardedFor(newVisitor())
    await exhaust(() => visitor)

    const res = await post('/api/auth/email/send-code', visitor).send({
      email: EMAIL,
      purpose: 'reset_password',
    })

    expectTooMany(res)
    expect(testApp.email.sent).toHaveLength(0)
  })

  it('续期不受限，跨站请求不耗额度', async () => {
    const visitor = forwardedFor(newVisitor())
    for (let i = 0; i < 20; i++) {
      await post('/api/auth/login', visitor).set('Origin', 'https://evil.example').expect(403)
    }

    const res = await post('/api/auth/login', visitor)
      .set('X-Client', 'app')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200)
    const { refreshToken } = res.body as { refreshToken: string }
    for (let i = 0; i < 20; i++) {
      await post('/api/auth/refresh', visitor)
        .set('Cookie', `cx_refresh=${refreshToken}`)
        .expect(200)
    }
  })

  it('续期不受限，跨站请求不耗额度：超额后续期、查询、公钥、协议、退出仍可用', async () => {
    const visitor = forwardedFor(newVisitor())
    await exhaust(() => visitor)

    for (const path of ['/api/auth/session', '/api/auth/jwks.json', '/api/legal/version']) {
      await testApp.http.get(path).set('X-Forwarded-For', visitor).expect(200)
    }
    await post('/api/auth/refresh', visitor).expect(401)
    await post('/api/auth/logout', visitor).expect(200)
  })
})

describe('按 CloudFront 记录的地址识别访客', () => {
  it('不同访客分别计数', async () => {
    const first = forwardedFor(newVisitor())
    await exhaust(() => first)
    expectTooMany(await post('/api/auth/login', first))

    await post('/api/auth/login', forwardedFor(newVisitor())).expect(400)
  })

  it('在前面追加伪造地址无效', async () => {
    const visitor = forwardedFor(newVisitor())
    let forged = 0
    const spoofed = () => `203.0.113.${++forged}, ${visitor}`
    await exhaust(spoofed)

    expectTooMany(await post('/api/auth/login', spoofed()))
  })

  it('不同访客分别计数：IPv6 同一网段算同一访客', async () => {
    let host = 0
    await exhaust(() => forwardedFor(`2001:db8:9:9::${++host}`))

    expectTooMany(await post('/api/auth/login', forwardedFor('2001:db8:9:9:ffff::1')))
  })

  it.each(['', '203.0.113.7', ', ,', 'unknown, 130.176.0.1'])(
    '不同访客分别计数：异常的 X-Forwarded-For %j 不报错',
    async (forwarded) => {
      const res = await post('/api/auth/login', forwarded)

      expect([400, 429]).toContain(res.status)
    },
  )

  it('在前面追加伪造地址无效：未配回源密钥时按连接地址计数', async () => {
    for (let i = 0; i < 10; i++) {
      await local.http.post('/api/auth/login').send({}).expect(400)
    }

    expectTooMany(await local.http.post('/api/auth/login').send({}))
  })
})
