import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as passwords from '../../src/auth/password.util'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { TotpService } from '../../src/totp/totp.service'
import { stepOf, totpAt } from '../../src/totp/totp.util'
import { captureOutput } from '../capture-output'
import { startTestApp, type TestApp } from './harness'

// 只数调用次数，实现原样保留
vi.mock('../../src/auth/password.util', async (importOriginal) => {
  const original = await importOriginal<typeof passwords>()
  return {
    ...original,
    verifyPassword: vi.fn(original.verifyPassword),
    burnPasswordCheck: vi.fn(original.burnPasswordCheck),
  }
})

const EMAIL = 'alice@example.com'
const OTHER = 'bob@example.com'
const PASSWORD = 'abc12345'
const NEW_PASSWORD = 'Newpass123'
const DIGIT_PASSWORD = 'abc987654321'
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const STEP_MS = 30_000

const LOGIN_FAILED = { statusCode: 401, message: '邮箱或密码错误' }
const REQUIRED = { statusCode: 401, message: '请输入两步验证码', mfaRequired: true }
const APP_SUFFIX = {
  statusCode: 401,
  message: '请把验证器里的 6 位验证码直接接在密码后面再登录',
  mfaRequired: true,
}
const REJECTED = { statusCode: 401, message: '验证码错误或已用过', mfaRequired: true }
const TOO_MANY = '验证码错误次数过多，请 24 小时后再试，或重置密码'

let testApp: TestApp
let service: TotpService

beforeAll(async () => {
  testApp = await startTestApp()
  service = testApp.app.get(TotpService)
})
afterAll(async () => {
  await testApp?.close()
})
beforeEach(async () => {
  await testApp.dataSource.query(
    'TRUNCATE users, auth_verification_codes, auth_email_quota CASCADE',
  )
  testApp.email.reset()
})
afterEach(() => {
  vi.restoreAllMocks()
})

async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return testApp.dataSource.query<T[]>(sql, params)
}

async function insertUser(email = EMAIL, password = PASSWORD): Promise<string> {
  const rows = await query<{ id: string }>(
    'INSERT INTO users (email, password_hash, terms_version) VALUES ($1, $2, $3) RETURNING id',
    [email, await passwords.hashPassword(password), LEGAL_VERSION],
  )
  return rows[0].id
}

function login(body: { password?: string; code?: unknown; email?: string } = {}) {
  return testApp.http.post('/api/auth/login').send({ email: EMAIL, password: PASSWORD, ...body })
}

function loginApp(body: Parameters<typeof login>[0] = {}) {
  return login(body).set('X-Client', 'app')
}

function base32Decode(text: string): Buffer {
  const bits = [...text].map((c) => BASE32.indexOf(c).toString(2).padStart(5, '0')).join('')
  return Buffer.from(bits.match(/.{8}/g)?.map((byte) => parseInt(byte, 2)) ?? [])
}

function codeFor(secret: string, offset = 0): string {
  return totpAt(base32Decode(secret), stepOf(testApp.clock.now()) + offset)
}

// 前后三个时段的码都不会是它
function wrongCode(secret: string): string {
  const valid = [-1, 0, 1].map((offset) => codeFor(secret, offset))
  return ['000000', '111111', '222222', '333333'].find((code) => !valid.includes(code)) as string
}

async function webToken(email = EMAIL, password = PASSWORD): Promise<string> {
  const res = await loginApp({ email, password }).expect(200)
  return (res.body as { refreshToken: string }).refreshToken
}

function manage(path: string, token: string, body: object) {
  return testApp.http.post(`/api/auth/totp/${path}`).set('Cookie', `cx_refresh=${token}`).send(body)
}

// 开启后时钟走一个时段：开启用掉的那个验证码不能再用
async function enabledUser(email = EMAIL, password = PASSWORD) {
  const userId = await insertUser(email, password)
  const token = await webToken(email, password)
  const setup = await manage('setup', token, { password }).expect(200)
  const { secret } = setup.body as { secret: string }
  const enableCode = codeFor(secret)
  const enabled = await manage('enable', token, { code: enableCode }).expect(200)
  const { recoveryCodes } = enabled.body as { recoveryCodes: string[] }
  testApp.clock.advance(STEP_MS)
  return { userId, token, secret, recoveryCodes, enableCode }
}

async function counters(userId: string) {
  const rows = await query<{ login: number; totp: number; locked: boolean; since: Date | null }>(
    `SELECT u.failed_login_count AS login, t.failed_count AS totp,
            u.locked_until IS NOT NULL AS locked, t.failed_window_started_at AS since
       FROM users u JOIN user_totp t ON t.user_id = u.id WHERE u.id = $1`,
    [userId],
  )
  return rows[0]
}

async function sessionCount(userId: string): Promise<number> {
  const rows = await query<unknown>('SELECT 1 FROM auth_sessions WHERE user_id = $1', [userId])
  return rows.length
}

// 连错 10 次，每 5 次等一轮锁定过去
async function exhaust(secret: string): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await login({ code: wrongCode(secret) }).expect(401)
    if (i % 5 === 4) testApp.clock.advance(15 * MINUTE_MS)
  }
}

describe('开启后登录需要验证码', () => {
  it('缺验证码：401 带 mfaRequired，没有令牌和 Cookie，不计失败也不清零', async () => {
    const { userId, secret } = await enabledUser()
    await login({ code: wrongCode(secret) }).expect(401)
    const before = await counters(userId)
    const sessions = await sessionCount(userId)

    for (const code of [undefined, null, '', '  ']) {
      const res = await login({ code }).expect(401)
      expect(res.body).toEqual(REQUIRED)
      expect(res.headers['set-cookie']).toBeUndefined()
    }

    expect(await counters(userId)).toEqual(before)
    expect(before).toMatchObject({ login: 1, totp: 1 })
    expect(await sessionCount(userId)).toBe(sessions)
  })

  it('带正确验证码：返回形式与未开启相同，清掉登录失败计数', async () => {
    const { userId, secret } = await enabledUser()
    await login({ code: wrongCode(secret) }).expect(401)

    const res = await login({ code: codeFor(secret) }).expect(200)

    expect(res.body).toEqual({ status: 'active' })
    expect(res.headers['set-cookie']).toHaveLength(2)
    // 正确的验证码退回占用的那次，输错的那次还在
    expect(await counters(userId)).toMatchObject({ login: 0, totp: 1 })
  })

  it('带正确验证码：中间带空格的验证码通过', async () => {
    const { userId, secret } = await enabledUser()
    const code = codeFor(secret)

    await login({ code: `${code.slice(0, 3)} ${code.slice(3)}` }).expect(200)

    expect(await counters(userId)).toMatchObject({ totp: 0, since: null })
  })

  it('密码错误不泄露：与未开启账号的响应完全相同', async () => {
    const { secret } = await enabledUser()
    await insertUser(OTHER)

    const enabled = await login({ password: 'nope12345', code: codeFor(secret) }).expect(401)
    const plain = await login({ email: OTHER, password: 'nope12345' }).expect(401)

    expect(enabled.body).toEqual(LOGIN_FAILED)
    expect(enabled.body).toEqual(plain.body)
  })

  it('开启后登录需要验证码：错误的验证码 401，两个计数都加', async () => {
    const { userId, secret } = await enabledUser()

    const res = await login({ code: wrongCode(secret) }).expect(401)

    expect(res.body).toEqual(REJECTED)
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await counters(userId)).toMatchObject({ login: 1, totp: 1 })
  })

  it('错误格式与语言：英文提示；code 超过 32 位是请求格式错误', async () => {
    const { secret } = await enabledUser()

    const missing = await login().set('Accept-Language', 'en').expect(401)
    expect(missing.body).toEqual({
      statusCode: 401,
      message: 'Enter your two-step verification code',
      mfaRequired: true,
    })
    const app = await loginApp().set('Accept-Language', 'en').expect(401)
    expect(app.body).toMatchObject({
      message: 'Add the 6-digit code from your authenticator right after your password',
    })
    await login({ code: codeFor(secret).padEnd(33, ' ') }).expect(400)
  })

  it('验证器密钥加密存放：换了加密密钥后验证码得 401，恢复码仍可登录', async () => {
    const { secret, recoveryCodes } = await enabledUser()
    const restarted = await startTestApp({ database: testApp.database })
    try {
      restarted.clock.advance(testApp.clock.now().getTime() - restarted.clock.now().getTime())
      const send = (code: string) =>
        restarted.http.post('/api/auth/login').send({ email: EMAIL, password: PASSWORD, code })

      expect((await send(codeFor(secret)).expect(401)).body).toEqual(REJECTED)
      await send(recoveryCodes[0]).expect(200)
    } finally {
      await restarted.close()
    }
  })
})

describe('旧版 App 把验证码接在密码后面', () => {
  it('App 拼接登录：返回访问令牌和刷新令牌', async () => {
    const { secret } = await enabledUser()

    const res = await loginApp({ password: `${PASSWORD}${codeFor(secret)}` }).expect(200)

    expect(res.body).toEqual({
      accessToken: expect.any(String) as string,
      refreshToken: expect.any(String) as string,
    })
    const [, payload] = (res.body as { accessToken: string }).accessToken.split('.')
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toHaveProperty('amr', [
      'pwd',
      'otp',
      'mfa',
    ])
  })

  it('App 拼接登录：密码本身以 6 位数字结尾也能登录', async () => {
    const { secret } = await enabledUser(EMAIL, DIGIT_PASSWORD)

    expect((await loginApp({ password: DIGIT_PASSWORD }).expect(401)).body).toEqual(APP_SUFFIX)
    await loginApp({ password: `${DIGIT_PASSWORD}${codeFor(secret)}` }).expect(200)
  })

  it('App 拼接登录：带了 code 字段时按整串验密码，不再拆分', async () => {
    const { secret } = await enabledUser()

    const res = await loginApp({
      password: `${PASSWORD}${codeFor(secret)}`,
      code: codeFor(secret),
    }).expect(401)

    expect(res.body).toEqual(LOGIN_FAILED)
  })

  it('App 拼接登录：拼的验证码错误得 401 并计两个计数', async () => {
    const { userId, secret } = await enabledUser()

    const res = await loginApp({ password: `${PASSWORD}${wrongCode(secret)}` }).expect(401)

    expect(res.body).toEqual(REJECTED)
    expect(await counters(userId)).toMatchObject({ login: 1, totp: 1 })
  })

  it('App 只给密码：401 提示接在密码后面，没有令牌', async () => {
    const { userId } = await enabledUser()
    const sessions = await sessionCount(userId)

    const res = await loginApp().expect(401)

    expect(res.body).toEqual(APP_SUFFIX)
    expect(await counters(userId)).toMatchObject({ login: 0, totp: 0 })
    expect(await sessionCount(userId)).toBe(sessions)
  })

  it('网页拼接与未开启账号：都是邮箱或密码错误', async () => {
    const { secret } = await enabledUser()
    await insertUser(OTHER)

    const web = await login({ password: `${PASSWORD}${codeFor(secret)}` }).expect(401)
    const app = await loginApp({ email: OTHER, password: `${PASSWORD}246810` }).expect(401)

    expect(web.body).toEqual(LOGIN_FAILED)
    expect(app.body).toEqual(LOGIN_FAILED)
  })

  it('旧版 App 把验证码接在密码后面：末 6 位是数字时一律算两次密码摘要', async () => {
    const userId = await insertUser()
    await enabledUser(OTHER)
    const password = `${PASSWORD}246810`
    const digests = async (send: () => PromiseLike<unknown>) => {
      vi.mocked(passwords.verifyPassword).mockClear()
      vi.mocked(passwords.burnPasswordCheck).mockClear()
      await send()
      return (
        vi.mocked(passwords.verifyPassword).mock.calls.length +
        vi.mocked(passwords.burnPasswordCheck).mock.calls.length
      )
    }

    for (const email of [EMAIL, OTHER, 'nobody@example.com', 'not-an-email']) {
      expect(await digests(() => loginApp({ email, password }))).toBe(2)
    }
    await query('UPDATE users SET status = 0 WHERE id = $1', [userId])
    expect(await digests(() => loginApp({ password }))).toBe(2)

    expect(await digests(() => loginApp({ email: OTHER }))).toBe(1)
    expect(await digests(() => login({ email: OTHER, password }))).toBe(1)
    expect(await digests(() => loginApp({ email: OTHER, password, code: '123456' }))).toBe(1)
  })
})

describe('同一个验证码只能用一次', () => {
  it('重放：成功用过的验证码 30 秒内再用得 401', async () => {
    const { secret } = await enabledUser()
    const code = codeFor(secret)
    await login({ code }).expect(200)

    const res = await login({ code }).expect(401)

    expect(res.body).toEqual(REJECTED)
  })

  it('同一个验证码只能用一次：开启时用掉的验证码不能再登录或关闭', async () => {
    const userId = await insertUser()
    const token = await webToken()
    const { secret } = (await manage('setup', token, { password: PASSWORD }).expect(200)).body as {
      secret: string
    }
    const code = codeFor(secret)
    await manage('enable', token, { code }).expect(200)

    expect((await login({ code }).expect(401)).body).toEqual(REJECTED)
    await manage('disable', token, { password: PASSWORD, code }).expect(400)

    expect(await service.isEnabled(userId)).toBe(true)
  })

  it('同一个验证码只能用一次：登录用过的验证码及更早时段的不能用于管理操作', async () => {
    const { token, secret } = await enabledUser()
    const earlier = codeFor(secret)
    testApp.clock.advance(STEP_MS)
    const code = codeFor(secret)
    await login({ code }).expect(200)

    for (const used of [code, earlier]) {
      await manage('recovery-codes', token, { password: PASSWORD, code: used }).expect(400)
      await manage('disable', token, { password: PASSWORD, code: used }).expect(400)
    }
  })

  it('并发提交与时间偏差：两个请求恰好一个成功，早 90 秒的验证码被拒', async () => {
    const { secret } = await enabledUser()
    testApp.clock.advance(3 * STEP_MS)
    const code = codeFor(secret)

    const results = await Promise.all([login({ code }), login({ code })])

    expect(results.map((res) => res.status).sort()).toEqual([200, 401])
    expect((await login({ code: codeFor(secret, -3) }).expect(401)).body).toEqual(REJECTED)
  })

  it('并发提交与时间偏差：数据库层面并发核对同一验证码只有一个通过', async () => {
    const { userId, secret } = await enabledUser()
    const code = codeFor(secret)

    const results = await Promise.all(
      Array.from({ length: 5 }, () => service.verifySecondFactor(userId, code)),
    )

    expect(results.filter((result) => result === 'ok')).toHaveLength(1)
  })

  it('同一个验证码只能用一次：前后各一个时段接受', async () => {
    const { secret } = await enabledUser()
    testApp.clock.advance(3 * STEP_MS)

    await login({ code: codeFor(secret, -1) }).expect(200)
    await login({ code: codeFor(secret, 1) }).expect(200)
  })
})

describe('恢复码', () => {
  it('恢复码登录一次：第一次成功、剩余 9 个，第二次 401', async () => {
    const { token, recoveryCodes } = await enabledUser()

    await login({ code: recoveryCodes[0].toUpperCase() }).expect(200)
    expect((await login({ code: recoveryCodes[0] }).expect(401)).body).toEqual(REJECTED)

    const status = await testApp.http
      .get('/api/auth/totp')
      .set('Cookie', `cx_refresh=${token}`)
      .expect(200)
    expect(status.body).toEqual({ enabled: true, recoveryCodesLeft: 9 })
  })

  it('换一组：旧码登录返回 401', async () => {
    const { token, secret, recoveryCodes } = await enabledUser()
    await manage('recovery-codes', token, { password: PASSWORD, code: codeFor(secret) }).expect(200)

    expect((await login({ code: recoveryCodes[0] }).expect(401)).body).toEqual(REJECTED)
  })
})

describe('连续输错密码后锁定', () => {
  it('第 5 次后锁定：验证码输错 5 次后正确凭据得 429', async () => {
    const { secret } = await enabledUser()
    for (let i = 0; i < 5; i++) await login({ code: wrongCode(secret) }).expect(401)

    const res = await login({ code: codeFor(secret) }).expect(429)

    expect(res.body).toMatchObject({ retryAfterSeconds: 900 })
  })

  it('不带验证码的请求不能清零：错 4 次后只给密码，再错一次就锁定', async () => {
    const { userId, secret } = await enabledUser()
    for (let i = 0; i < 4; i++) await login({ code: wrongCode(secret) }).expect(401)

    await login().expect(401)
    await loginApp().expect(401)
    await login({ code: wrongCode(secret) }).expect(401)

    expect((await counters(userId)).locked).toBe(true)
  })
})

describe('验证码试错次数限制', () => {
  it('第 11 次：跨多次锁定错满 10 次后，正确的验证码和恢复码都得 429', async () => {
    const { userId, secret, recoveryCodes } = await enabledUser()
    const startedAt = testApp.clock.now().getTime()
    await exhaust(secret)

    for (const code of [codeFor(secret), recoveryCodes[0]]) {
      const res = await login({ code }).expect(429)
      expect(res.body).toEqual({
        statusCode: 429,
        message: TOO_MANY,
        retryAfterSeconds: 86400 - (testApp.clock.now().getTime() - startedAt) / 1000,
      })
      expect(res.headers['set-cookie']).toBeUndefined()
    }
    expect(await counters(userId)).toMatchObject({ login: 0, totp: 10, locked: true })
    const unused = await query(
      'SELECT 1 FROM totp_recovery_codes WHERE user_id = $1 AND used_at IS NULL',
      [userId],
    )
    expect(unused).toHaveLength(10)
  })

  it('验证码试错次数限制：固定窗口从第一次输错起算，到期后重新计数', async () => {
    const { userId, secret } = await enabledUser()
    // 成功的尝试不能开启窗口
    await login({ code: codeFor(secret) }).expect(200)
    testApp.clock.advance(HOUR_MS)
    const firstWrong = testApp.clock.now().getTime()
    await exhaust(secret)

    testApp.clock.advance(firstWrong + 24 * HOUR_MS - testApp.clock.now().getTime() - 1000)
    expect((await login({ code: codeFor(secret) }).expect(429)).body).toMatchObject({
      retryAfterSeconds: 1,
    })
    testApp.clock.advance(1000)
    await login({ code: wrongCode(secret) }).expect(401)

    expect(await counters(userId)).toMatchObject({ totp: 1, since: testApp.clock.now() })
  })

  it('验证码试错次数限制：并发 20 次错误验证码最多比对 10 次', async () => {
    const { userId, secret } = await enabledUser()
    const code = wrongCode(secret)

    const results = await Promise.all(
      Array.from({ length: 20 }, () => service.verifySecondFactor(userId, code)),
    )

    expect(results.filter((result) => result === 'wrong')).toHaveLength(10)
    expect(results.filter((result) => result === 'limited')).toHaveLength(10)
    expect((await counters(userId)).totp).toBe(10)
  })

  it('验证码试错次数限制：关闭和换恢复码也得 429，非数字的换码请求同样受限', async () => {
    const { userId, token, secret, recoveryCodes } = await enabledUser()
    await exhaust(secret)
    const attempts = [
      ['disable', codeFor(secret)],
      ['disable', recoveryCodes[0]],
      ['recovery-codes', codeFor(secret)],
      ['recovery-codes', recoveryCodes[0]],
    ]

    for (const [path, code] of attempts) {
      const res = await manage(path, token, { password: PASSWORD, code }).expect(429)
      expect(res.body).toMatchObject({ message: TOO_MANY })
      expect((res.body as { retryAfterSeconds: number }).retryAfterSeconds).toBeGreaterThan(0)
    }
    expect(await service.isEnabled(userId)).toBe(true)
    expect((await counters(userId)).totp).toBe(10)
  })

  it('验证码试错次数限制：换恢复码时提交恢复码也计入次数', async () => {
    const { userId, token, recoveryCodes } = await enabledUser()

    await manage('recovery-codes', token, { password: PASSWORD, code: recoveryCodes[0] }).expect(
      400,
    )

    expect(await counters(userId)).toMatchObject({ login: 1, totp: 1 })
  })

  it('验证码试错次数限制：开启时输错同样计入，满 10 次后 429', async () => {
    const userId = await insertUser()
    const token = await webToken()
    const setup = async () => {
      const res = await manage('setup', token, { password: PASSWORD }).expect(200)
      return (res.body as { secret: string }).secret
    }
    // 锁定 15 分钟比密钥有效期长，每轮重新取
    for (let round = 0; round < 2; round++) {
      const secret = await setup()
      for (let i = 0; i < 5; i++) {
        await manage('enable', token, { code: wrongCode(secret) }).expect(400)
      }
      testApp.clock.advance(15 * MINUTE_MS)
    }
    const secret = await setup()

    const res = await manage('enable', token, { code: codeFor(secret) }).expect(429)

    expect(res.body).toMatchObject({ message: TOO_MANY })
    expect(await service.isEnabled(userId)).toBe(false)
  })

  it('重置密码后恢复：清零后用新密码和验证码登录成功', async () => {
    const { userId, secret } = await enabledUser()
    await exhaust(secret)
    await testApp.http
      .post('/api/auth/email/send-code')
      .send({ email: EMAIL, purpose: 'reset_password' })
      .expect(200)
    await testApp.http
      .post('/api/auth/password/reset')
      .send({ email: EMAIL, code: testApp.email.lastCode(), newPassword: NEW_PASSWORD })
      .expect(200)

    expect(await counters(userId)).toMatchObject({ totp: 0, since: null })
    expect((await login({ password: NEW_PASSWORD }).expect(401)).body).toEqual(REQUIRED)
    await login({ password: NEW_PASSWORD, code: codeFor(secret) }).expect(200)
  })
})

describe('两步验证操作记入日志', () => {
  it('试错：有错误与达到上限的日志行，不含提交过的内容', async () => {
    const { userId, secret } = await enabledUser()
    const wrong = wrongCode(secret)
    const output = captureOutput()

    await exhaust(secret)
    await login({ code: wrong }).expect(429)

    const events = output
      .lines()
      .map((line) => JSON.parse(line) as { message: { event?: string; userId?: string } })
      .map(({ message }) => message)
      .filter((message) => message.event?.startsWith('totp_'))
    expect(events.filter((e) => e.event === 'totp_code_rejected')).toHaveLength(10)
    expect(events.filter((e) => e.event === 'totp_limit_reached')).toEqual([
      { event: 'totp_limit_reached', userId },
    ])
    for (const sensitive of [EMAIL, PASSWORD, secret, wrong]) {
      expect(output.text()).not.toContain(sensitive)
    }
  })
})
