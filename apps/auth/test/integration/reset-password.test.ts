import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { hashPassword } from '../../src/auth/password.util'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const PASSWORD = 'Passw0rd1'
const NEW_PASSWORD = 'newpass123'
const ORIGIN = 'http://localhost:5174'
const CODE_INVALID = { statusCode: 400, message: '验证码错误或已过期' }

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
  await clear()
})

async function clear(): Promise<void> {
  await testApp.dataSource.query(
    'TRUNCATE users, auth_verification_codes, auth_email_quota CASCADE',
  )
  testApp.email.reset()
}

async function insertUser(): Promise<void> {
  await testApp.dataSource.query(
    `INSERT INTO users (email, password_hash, terms_version) VALUES ($1, $2, '2026-12-23')`,
    [EMAIL, passwordHash],
  )
}

async function sendCode(purpose = 'reset_password', email = EMAIL): Promise<string> {
  await testApp.http.post('/api/auth/email/send-code').send({ email, purpose }).expect(200)
  return testApp.email.lastCode()
}

function reset(code: string, { email = EMAIL, newPassword = NEW_PASSWORD } = {}) {
  return testApp.http.post('/api/auth/password/reset').send({ email, code, newPassword })
}

function loginApp(password = PASSWORD) {
  return testApp.http
    .post('/api/auth/login')
    .set('X-Client', 'app')
    .send({ email: EMAIL, password })
}

function refreshApp(refreshToken: string) {
  return testApp.http.post('/api/auth/refresh').set('X-Client', 'app').send({ refreshToken })
}

function tokenOf(res: { body: unknown }): string {
  return (res.body as { refreshToken: string }).refreshToken
}

describe('用验证码重置密码', () => {
  it('重置后旧会话失效', async () => {
    await insertUser()
    const appToken = tokenOf(await loginApp().expect(200))
    const web = await testApp.http
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200)
    const webCookie = (web.get('Set-Cookie') ?? [])
      .find((cookie) => cookie.startsWith('cx_refresh='))!
      .split(';')[0]
    const code = await sendCode()
    testApp.clock.advance(1000)

    const res = await reset(code, { email: ' ALICE@example.com ' }).expect(200)

    expect(res.body).toEqual({ success: true })
    expect(res.headers['set-cookie']).toBeUndefined()
    await refreshApp(appToken).expect(401)
    await testApp.http
      .post('/api/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', webCookie)
      .expect(401)
    await loginApp(PASSWORD).expect(401)
    await loginApp(NEW_PASSWORD).expect(200)
    const [user] = await testApp.dataSource.query<
      { password_updated_at: Date; updated_at: Date }[]
    >('SELECT password_updated_at, updated_at FROM users')
    expect(user.password_updated_at).toEqual(testApp.clock.now())
    expect(user.updated_at).toEqual(testApp.clock.now())
  })

  it('重置后旧会话失效：同时清零锁定计数', async () => {
    await insertUser()
    for (let i = 0; i < 5; i++) await loginApp('wrong-Pass1').expect(401)
    await loginApp().expect(429)

    await reset(await sendCode()).expect(200)

    await loginApp(NEW_PASSWORD).expect(200)
    const rows = await testApp.dataSource.query<unknown[]>(
      'SELECT failed_login_count, locked_until FROM users',
    )
    expect(rows).toEqual([{ failed_login_count: 0, locked_until: null }])
  })

  it('用途不符或账号不存在：注册用途的验证码', async () => {
    const code = await sendCode('register')
    await insertUser()

    const res = await reset(code).expect(400)

    expect(res.body).toEqual(CODE_INVALID)
    await loginApp().expect(200)
  })

  it('用途不符或账号不存在：未注册的邮箱', async () => {
    const res = await reset('123456', { email: 'nobody@example.com' }).expect(400)

    expect(res.body).toEqual(CODE_INVALID)
  })

  it('用途不符或账号不存在：验证码正确但账号已封禁', async () => {
    await insertUser()
    const code = await sendCode()
    await testApp.dataSource.query('UPDATE users SET status = 3')

    const res = await reset(code).expect(400)

    expect(res.body).toEqual(CODE_INVALID)
    const rows = await testApp.dataSource.query<{ password_hash: string }[]>(
      'SELECT password_hash FROM users',
    )
    expect(rows[0].password_hash).toBe(passwordHash)
  })

  it('用验证码重置密码：弱密码返回 400 且不消耗验证码', async () => {
    await insertUser()
    const code = await sendCode()

    const res = await reset(code, { newPassword: 'abc1234' }).expect(400)

    expect(res.body).toEqual({ statusCode: 400, message: '密码至少需要 8 位' })
    await reset(code).expect(200)
  })

  // 并发用例靠时机，这条固定住最坏的交错：旧密码会话已插入但未提交时重置开始
  it('重置后旧会话失效：重置等未提交的旧密码会话落库后一并删掉', async () => {
    await insertUser()
    const code = await sendCode()
    const login = testApp.dataSource.createQueryRunner()
    await login.startTransaction()
    try {
      await login.query(
        `INSERT INTO auth_sessions (user_id, token_hash, expires_at)
         SELECT id, repeat('0', 64), now() + interval '1 day' FROM users FOR SHARE`,
      )
      // supertest 的请求到 then 时才发出
      const pending = reset(code).then((res) => res)
      await vi.waitFor(async () => {
        const waiting = await testApp.dataSource.query<unknown[]>(
          `SELECT 1 FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        )
        expect(waiting).toHaveLength(1)
      })
      await login.commitTransaction()

      expect((await pending).status).toBe(200)
    } finally {
      if (login.isTransactionActive) await login.rollbackTransaction()
      await login.release()
    }
    const rows = await testApp.dataSource.query<unknown[]>('SELECT 1 FROM auth_sessions')
    expect(rows).toHaveLength(0)
  })

  // 旧密码登录发起的时刻逐轮错开，覆盖核对密码与插入会话的前后两侧
  it('重置后旧会话失效：与旧密码登录并发', async () => {
    let survivors = 0
    let issued = 0
    for (let round = 0; round < 10; round++) {
      await clear()
      await insertUser()
      const code = await sendCode()

      const logins = Array.from({ length: 4 }, (_, i) =>
        new Promise((resolve) => setTimeout(resolve, round * 8 + i * 12)).then(() => loginApp()),
      )
      const [done, ...attempts] = await Promise.all([reset(code), ...logins])

      expect(done.status).toBe(200)
      for (const attempt of attempts) {
        // 429 不会出现：账号没有失败记录
        expect([200, 401]).toContain(attempt.status)
        if (attempt.status !== 200) continue
        issued++
        if ((await refreshApp(tokenOf(attempt))).status !== 401) survivors++
      }
    }
    expect(survivors).toBe(0)
    // 一个会话都没建成就说明没有真正交错
    expect(issued).toBeGreaterThan(0)
  })

  it.each([
    ['newPassword 缺失', { email: EMAIL, code: '123456' }],
    ['code 是数字', { email: EMAIL, code: 123456, newPassword: NEW_PASSWORD }],
    ['email 是数组', { email: [EMAIL], code: '123456', newPassword: NEW_PASSWORD }],
  ])('用验证码重置密码：%s 返回 400', async (_name, payload) => {
    const res = await testApp.http.post('/api/auth/password/reset').send(payload).expect(400)

    expect(res.body).toEqual({ statusCode: 400, message: '请求格式不正确' })
  })
})
