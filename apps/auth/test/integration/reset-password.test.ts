import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { hashPassword } from '../../src/auth/password.util'
import { UserRepository } from '../../src/auth/user.repository'
import { SessionRepository } from '../../src/sessions/session.repository'
import { hold, releaseHolds, waitForLockWaiters } from './gate'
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
afterEach(releaseHolds)

async function clear(): Promise<void> {
  await testApp.dataSource.query(
    'TRUNCATE users, auth_verification_codes, auth_email_quota CASCADE',
  )
  testApp.email.reset()
}

async function insertUser(): Promise<void> {
  await testApp.dataSource.query(
    `INSERT INTO users (email, password_hash, terms_version) VALUES ($1, $2, $3)`,
    [EMAIL, passwordHash, LEGAL_VERSION],
  )
}

// supertest 的请求到 then 时才发出；要让它在后台跑就得先调一次
function start<T>(request: PromiseLike<T>): Promise<T> {
  return Promise.resolve(request.then((res) => res))
}

async function sessionCount(): Promise<number> {
  const rows = await testApp.dataSource.query<unknown[]>('SELECT 1 FROM auth_sessions')
  return rows.length
}

// 拦在重置写库之前：此时验证码已核对、新密码摘要已算好
function holdResetWrite() {
  return hold(testApp.app.get(UserRepository), 'resetPasswordAndRevokeSessions')
}

// 拦在建会话之前：此时旧密码已核对通过
function holdSessionInsert() {
  return hold(testApp.app.get(SessionRepository), 'insertIfUnchanged')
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

  // 交错的最坏情况：旧密码会话已插入但未提交时重置开始写库
  it('重置后旧会话失效：重置等未提交的旧密码会话落库后一并删掉', async () => {
    await insertUser()
    const code = await sendCode()
    const write = holdResetWrite()
    const login = testApp.dataSource.createQueryRunner()
    await login.startTransaction()
    try {
      await login.query(
        `INSERT INTO auth_sessions (user_id, token_hash, expires_at)
         SELECT id, repeat('0', 64), now() + interval '1 day' FROM users FOR SHARE`,
      )
      const pending = start(reset(code))
      await write.reached
      write.release()
      await waitForLockWaiters(testApp.dataSource, 1)
      await login.commitTransaction()

      expect((await pending).status).toBe(200)
    } finally {
      if (login.isTransactionActive) await login.rollbackTransaction()
      await login.release()
    }
    expect(await sessionCount()).toBe(0)
  })

  it('重置后旧会话失效：与旧密码登录并发，登录先建出会话', async () => {
    await insertUser()
    const code = await sendCode()
    const write = holdResetWrite()
    const pending = start(reset(code))
    await write.reached

    // 重置已在进行中，旧密码这时仍能登录
    const attempt = await loginApp().expect(200)
    expect(await sessionCount()).toBe(1)
    write.release()

    expect((await pending).status).toBe(200)
    await refreshApp(tokenOf(attempt)).expect(401)
    expect(await sessionCount()).toBe(0)
  })

  it('重置后旧会话失效：与旧密码登录并发，重置先提交', async () => {
    await insertUser()
    const code = await sendCode()
    const insert = holdSessionInsert()
    const attempt = start(loginApp())
    await insert.reached

    await reset(code).expect(200)
    insert.release()

    expect((await attempt).status).toBe(401)
    expect(await sessionCount()).toBe(0)
  })

  it('重置后旧会话失效：与旧密码登录并发，重置改了账号行但还没提交', async () => {
    await insertUser()
    await loginApp().expect(200)
    const code = await sendCode()
    const write = holdResetWrite()
    const insert = holdSessionInsert()
    const blocker = testApp.dataSource.createQueryRunner()
    await blocker.startTransaction()
    try {
      // 占住已有的会话行：重置改完账号行后停在删除会话这一步，事务不提交
      await blocker.query('SELECT 1 FROM auth_sessions FOR UPDATE')
      const attempt = start(loginApp())
      await insert.reached
      const pending = start(reset(code))
      await write.reached
      write.release()
      await waitForLockWaiters(testApp.dataSource, 1)
      insert.release()
      // 建会话必须等在账号行上
      await waitForLockWaiters(testApp.dataSource, 2)
      await blocker.commitTransaction()

      expect((await pending).status).toBe(200)
      expect((await attempt).status).toBe(401)
    } finally {
      if (blocker.isTransactionActive) await blocker.rollbackTransaction()
      await blocker.release()
    }
    expect(await sessionCount()).toBe(0)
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
