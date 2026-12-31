import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { AccountEventRepository } from '../../src/account-events/account-event.repository'
import { AccountDeletionRepository } from '../../src/auth/account-deletion.repository'
import { hashPassword } from '../../src/auth/password.util'
import { hold, releaseHolds } from './gate'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const OTHER = 'bob@example.com'
const PASSWORD = 'Passw0rd1'
const NEW_PASSWORD = 'newpass123'
const TERMS = LEGAL_VERSION
const SECRETARY_ORIGIN = 'http://localhost:5173'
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
  await testApp.dataSource.query(
    'TRUNCATE users, auth_verification_codes, auth_email_quota CASCADE',
  )
  // account_events 没有外键，级联清不到它
  await testApp.dataSource.query('TRUNCATE account_events')
  testApp.email.reset()
})
afterEach(() => {
  releaseHolds()
  vi.restoreAllMocks()
})

async function insertUser({ email = EMAIL, terms = TERMS } = {}): Promise<string> {
  const rows = await testApp.dataSource.query<{ id: string }[]>(
    `INSERT INTO users (email, password_hash, terms_version) VALUES ($1, $2, $3) RETURNING id`,
    [email, passwordHash, terms],
  )
  return rows[0].id
}

function loginApp(email = EMAIL, password = PASSWORD) {
  return testApp.http.post('/api/auth/login').set('X-Client', 'app').send({ email, password })
}

async function newTokens(email = EMAIL) {
  const res = await loginApp(email).expect(200)
  return res.body as { accessToken: string; refreshToken: string }
}

async function newToken(email = EMAIL): Promise<string> {
  return (await newTokens(email)).refreshToken
}

function refreshApp(refreshToken: string) {
  return testApp.http.post('/api/auth/refresh').set('X-Client', 'app').send({ refreshToken })
}

function deleteApp(refreshToken: string) {
  return testApp.http.post('/api/auth/account/delete').set('X-Client', 'app').send({ refreshToken })
}

// 主页发的请求没有请求体，也没有 Content-Type
function deleteWeb(refreshToken: string) {
  return testApp.http.post('/api/auth/account/delete').set('Cookie', `cx_refresh=${refreshToken}`)
}

async function sendCode(purpose: 'register' | 'reset_password', email = EMAIL): Promise<string> {
  await testApp.http.post('/api/auth/email/send-code').send({ email, purpose }).expect(200)
  return testApp.email.lastCode()
}

// 注册码只发给还没注册的邮箱，已注册账号名下的旧注册码只能直接插
async function insertRegisterCode(email: string): Promise<void> {
  await testApp.dataSource.query(
    `INSERT INTO auth_verification_codes (email, purpose, code_hash, expires_at)
     VALUES ($1, 'register', 'unused', now() + interval '10 minutes')`,
    [email],
  )
}

async function count(table: 'users' | 'auth_sessions' | 'account_events'): Promise<number> {
  const rows = await testApp.dataSource.query<unknown[]>(`SELECT 1 FROM ${table}`)
  return rows.length
}

async function codePurposes(email: string): Promise<string[]> {
  const rows = await testApp.dataSource.query<{ purpose: string }[]>(
    'SELECT purpose FROM auth_verification_codes WHERE email = $1 ORDER BY purpose',
    [email],
  )
  return rows.map((row) => row.purpose)
}

function expectBothCleared(res: { get(name: 'Set-Cookie'): string[] | undefined }) {
  const cookies = [...(res.get('Set-Cookie') ?? [])].sort()
  expect(cookies).toHaveLength(2)
  expect(cookies[0]).toMatch(/^cx_access=;.*Expires=Thu, 01 Jan 1970/)
  expect(cookies[1]).toMatch(/^cx_refresh=;.*Expires=Thu, 01 Jan 1970/)
}

describe('注销账号', () => {
  it('注销账号：App 注销', async () => {
    await insertUser()
    const appToken = await newToken()
    const webToken = await newToken()
    const code = await sendCode('reset_password')

    const res = await deleteApp(appToken).expect(200)

    expect(res.body).toEqual({ success: true })
    expect(res.headers['set-cookie']).toBeUndefined()
    await refreshApp(appToken).expect(401)
    await refreshApp(webToken).expect(401)
    await loginApp().expect(401)
    await testApp.http
      .post('/api/auth/password/reset')
      .send({ email: EMAIL, code, newPassword: NEW_PASSWORD })
      .expect(400)
  })

  it('注销账号：秘书网页注销', async () => {
    await insertUser()
    const token = await newToken()

    const res = await deleteWeb(token).set('Origin', SECRETARY_ORIGIN).expect(200)

    expect(res.body).toEqual({ success: true })
    expectBothCleared(res)
    expect(await count('users')).toBe(0)
  })

  it('注销账号：未同意新版协议也能注销', async () => {
    await insertUser({ terms: '2026-01-01' })
    const token = await newToken()

    const res = await deleteWeb(token).expect(200)

    expect(res.body).toEqual({ success: true })
    expect(await count('users')).toBe(0)
  })

  it('注销账号：只删除自己', async () => {
    const userId = await insertUser()
    await insertUser({ email: OTHER })
    const token = await newToken()
    const otherToken = await newToken(OTHER)
    await sendCode('reset_password')
    await insertRegisterCode(EMAIL)
    await sendCode('reset_password', OTHER)
    // 这里断言注销事务写下的原样，不能让随后的发送改掉它
    vi.spyOn(testApp.app.get(AccountEventRepository), 'claimDue').mockResolvedValue([])

    await deleteApp(token).expect(200)

    await refreshApp(otherToken).expect(200)
    await loginApp(OTHER).expect(200)
    expect(await codePurposes(OTHER)).toEqual(['reset_password'])
    expect(await codePurposes(EMAIL)).toEqual([])
    const events = await testApp.dataSource.query<Record<string, unknown>[]>(
      'SELECT * FROM account_events ORDER BY target',
    )
    const now = testApp.clock.now()
    expect(events).toEqual(
      ['blog', 'mysecretary'].map((target) => ({
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        user_id: userId,
        type: 'account.deleted',
        target,
        attempts: 0,
        next_attempt_at: now,
        created_at: now,
        updated_at: now,
      })),
    )
    expect(events[0].id).not.toBe(events[1].id)
  })

  it('注销账号：删除中途失败', async () => {
    await insertUser()
    const token = await newToken()
    await sendCode('reset_password')
    await testApp.dataSource.query(`
      CREATE FUNCTION fail_account_event() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'boom'; END $$
    `)
    try {
      await testApp.dataSource.query(`
        CREATE TRIGGER fail_account_event BEFORE INSERT ON account_events
        FOR EACH ROW EXECUTE FUNCTION fail_account_event()
      `)

      const res = await deleteWeb(token).expect(500)

      expect(res.headers['set-cookie']).toBeUndefined()
      expect(await count('users')).toBe(1)
      expect(await count('auth_sessions')).toBe(1)
      expect(await codePurposes(EMAIL)).toEqual(['reset_password'])
      expect(await count('account_events')).toBe(0)
    } finally {
      await testApp.dataSource.query('DROP FUNCTION fail_account_event() CASCADE')
    }
  })

  // 插事件本身失败挡不住「事件写在事务外」的错误，要让事务在提交时才失败
  it('注销通知不丢失：提交时失败，账号还在、不记通知', async () => {
    await insertUser()
    const token = await newToken()
    await testApp.dataSource.query(`
      CREATE FUNCTION fail_commit() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'boom'; END $$
    `)
    try {
      await testApp.dataSource.query(`
        CREATE CONSTRAINT TRIGGER fail_commit AFTER DELETE ON users
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fail_commit()
      `)

      await deleteApp(token).expect(500)

      expect(await count('users')).toBe(1)
      expect(await count('account_events')).toBe(0)
    } finally {
      await testApp.dataSource.query('DROP FUNCTION fail_commit() CASCADE')
    }
  })
})

describe('注销需要有效会话', () => {
  it.each(['Bearer', 'cx_access Cookie'])('注销需要有效会话：只有访问令牌（%s）', async (kind) => {
    await insertUser()
    const { accessToken } = await newTokens()
    const req = testApp.http.post('/api/auth/account/delete')

    await (
      kind === 'Bearer'
        ? req.set('X-Client', 'app').set('Authorization', `Bearer ${accessToken}`)
        : req.set('Cookie', `cx_access=${accessToken}`)
    ).expect(401)

    await loginApp().expect(200)
    expect(await count('account_events')).toBe(0)
  })

  it.each(['已退出', '已过期', '账号已封禁'])(
    '注销需要有效会话：会话已失效或账号已封禁（%s）',
    async (state) => {
      await insertUser()
      const token = await newToken()
      if (state === '已退出') {
        await testApp.http
          .post('/api/auth/logout')
          .set('X-Client', 'app')
          .send({ refreshToken: token })
          .expect(200)
      } else if (state === '已过期') {
        testApp.clock.advance(30 * DAY_MS)
      } else {
        await testApp.dataSource.query('UPDATE users SET status = 3 WHERE email = $1', [EMAIL])
      }

      await deleteApp(token).expect(401)
      const res = await deleteWeb(token).expect(401)

      expectBothCleared(res)
      expect(await count('users')).toBe(1)
      expect(await count('account_events')).toBe(0)
    },
  )

  it('注销需要有效会话：读到会话后、删除前已退出', async () => {
    await insertUser()
    const token = await newToken()
    const held = hold(testApp.app.get(AccountDeletionRepository), 'deleteAccount')
    // supertest 的请求到 then 时才发出
    const pending = Promise.resolve(deleteWeb(token).then((res) => res))
    await held.reached

    await testApp.http
      .post('/api/auth/logout')
      .set('X-Client', 'app')
      .send({ refreshToken: token })
      .expect(200)
    held.release()

    const res = await pending
    expect(res.status).toBe(401)
    expectBothCleared(res)
    expect(await count('users')).toBe(1)
    expect(await count('account_events')).toBe(0)
  })
})

describe('注销后重新注册', () => {
  async function register(password: string) {
    const code = await sendCode('register')
    const res = await testApp.http
      .post('/api/auth/register')
      .set('X-Client', 'app')
      .send({ email: EMAIL, password, code, nickname: '小明', termsVersion: TERMS })
      .expect(201)
    return res.body as { accessToken: string; refreshToken: string }
  }

  it('注销后重新注册：同一邮箱得到新编号', async () => {
    await testApp.dataSource.query(
      `INSERT INTO users (id, email, password_hash, terms_version) VALUES (7, $1, $2, $3)`,
      [EMAIL, passwordHash, TERMS],
    )
    await deleteApp(await newToken()).expect(200)

    const { accessToken } = await register(PASSWORD)

    const payload = Buffer.from(accessToken.split('.')[1], 'base64url').toString()
    expect(Number((JSON.parse(payload) as { sub: string }).sub)).toBeGreaterThanOrEqual(10001)
  })

  it('注销后重新注册：旧凭据无效', async () => {
    await insertUser()
    const oldToken = await newToken()
    await deleteApp(oldToken).expect(200)

    await register(NEW_PASSWORD)

    await loginApp(EMAIL, PASSWORD).expect(401)
    await refreshApp(oldToken).expect(401)
    await loginApp(EMAIL, NEW_PASSWORD).expect(200)
  })
})
