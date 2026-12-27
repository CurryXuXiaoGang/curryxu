import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { QueryRunner } from 'typeorm'
import { hashPassword } from '../../src/auth/password.util'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { SessionRepository } from '../../src/sessions/session.repository'
import { stepOf, totpAt } from '../../src/totp/totp.util'
import { hold, releaseHolds, waitForLockWaiters } from './gate'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const PASSWORD = 'abc12345'
const NEW_PASSWORD = 'Newpass123'
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const STEP_MS = 30_000
const AMR = ['pwd', 'otp', 'mfa']
const REQUIRED = { statusCode: 401, message: '请输入两步验证码', mfaRequired: true }

let testApp: TestApp
const runners: QueryRunner[] = []

beforeAll(async () => {
  testApp = await startTestApp()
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
afterEach(async () => {
  for (const runner of runners.splice(0)) {
    if (runner.isTransactionActive) await runner.rollbackTransaction()
    await runner.release()
  }
  releaseHolds()
})

async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return testApp.dataSource.query<T[]>(sql, params)
}

async function insertUser(): Promise<string> {
  const rows = await query<{ id: string }>(
    'INSERT INTO users (email, password_hash, terms_version) VALUES ($1, $2, $3) RETURNING id',
    [EMAIL, await hashPassword(PASSWORD), LEGAL_VERSION],
  )
  return rows[0].id
}

function loginApp(body: { password?: string; code?: string } = {}) {
  return testApp.http
    .post('/api/auth/login')
    .set('X-Client', 'app')
    .send({ email: EMAIL, password: PASSWORD, ...body })
}

interface Tokens {
  accessToken: string
  refreshToken: string
}

async function session(body: Parameters<typeof loginApp>[0] = {}): Promise<Tokens> {
  const res = await loginApp(body).expect(200)
  return res.body as Tokens
}

async function refresh(refreshToken: string): Promise<string> {
  const res = await testApp.http
    .post('/api/auth/refresh')
    .set('X-Client', 'app')
    .send({ refreshToken })
    .expect(200)
  return (res.body as Tokens).accessToken
}

async function status(refreshToken: string) {
  const res = await testApp.http
    .get('/api/auth/session')
    .set('Cookie', `cx_refresh=${refreshToken}`)
    .expect(200)
  return res.body as { status: string; totpEnabled?: boolean; mfa?: boolean }
}

function amrOf(accessToken: string): unknown {
  const payload = Buffer.from(accessToken.split('.')[1], 'base64url').toString()
  return (JSON.parse(payload) as { amr?: unknown }).amr
}

function manage(path: string, token: string, body: object) {
  return testApp.http.post(`/api/auth/totp/${path}`).set('Cookie', `cx_refresh=${token}`).send(body)
}

function codeFor(secret: string, offset = 0): string {
  const bits = [...secret].map((c) => BASE32.indexOf(c).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from(bits.match(/.{8}/g)?.map((byte) => parseInt(byte, 2)) ?? [])
  return totpAt(key, stepOf(testApp.clock.now()) + offset)
}

// 开启后时钟走一个时段：开启用掉的那个验证码不能再用
async function enable(token: string) {
  const setup = await manage('setup', token, { password: PASSWORD }).expect(200)
  const { secret } = setup.body as { secret: string }
  const enabled = await manage('enable', token, { code: codeFor(secret) }).expect(200)
  testApp.clock.advance(STEP_MS)
  return { secret, recoveryCodes: (enabled.body as { recoveryCodes: string[] }).recoveryCodes }
}

async function mfaMarks(): Promise<boolean[]> {
  const rows = await query<{ mfa: boolean }>(
    'SELECT mfa_at IS NOT NULL AS mfa FROM auth_sessions ORDER BY id',
  )
  return rows.map((row) => row.mfa)
}

// 在另一条连接上锁住几行，让被测的事务停在中途
async function lockRows(sql: string): Promise<QueryRunner> {
  const runner = testApp.dataSource.createQueryRunner()
  runners.push(runner)
  await runner.startTransaction()
  await runner.query(sql)
  return runner
}

describe('访问令牌的格式', () => {
  it('两步验证声明：带验证码登录的账号带 amr，未开启的没有', async () => {
    await insertUser()
    const plain = await session()
    expect(amrOf(plain.accessToken)).toBeUndefined()
    expect(amrOf(await refresh(plain.refreshToken))).toBeUndefined()

    const { secret } = await enable(plain.refreshToken)

    expect(amrOf((await session({ code: codeFor(secret) })).accessToken)).toEqual(AMR)
  })

  it('两步验证声明：恢复码登录同样带 amr', async () => {
    await insertUser()
    const { recoveryCodes } = await enable((await session()).refreshToken)

    const tokens = await session({ code: recoveryCodes[0] })

    expect(amrOf(tokens.accessToken)).toEqual(AMR)
    expect(amrOf(await refresh(tokens.refreshToken))).toEqual(AMR)
  })
})

describe('两步验证状态跟随会话', () => {
  it('旧会话不掉线也不算通过：开启所在的会话带 amr，另一个没有', async () => {
    await insertUser()
    const other = await session()
    const enrolling = await session()
    await enable(enrolling.refreshToken)

    expect(amrOf(await refresh(enrolling.refreshToken))).toEqual(AMR)
    expect(amrOf(await refresh(other.refreshToken))).toBeUndefined()
    expect(await status(other.refreshToken)).toMatchObject({ totpEnabled: true, mfa: false })
  })

  it('续期后保持：续期 3 次都带 amr，会话状态两项为 true', async () => {
    await insertUser()
    const { secret } = await enable((await session()).refreshToken)
    const tokens = await session({ code: codeFor(secret) })

    for (let i = 0; i < 3; i++) {
      testApp.clock.advance(STEP_MS)
      expect(amrOf(await refresh(tokens.refreshToken))).toEqual(AMR)
    }

    expect(await status(tokens.refreshToken)).toMatchObject({
      status: 'active',
      totpEnabled: true,
      mfa: true,
    })
  })

  it('两步验证状态跟随会话：注册建的会话不算通过', async () => {
    await testApp.http
      .post('/api/auth/email/send-code')
      .send({ email: EMAIL, purpose: 'register' })
      .expect(200)
    const res = await testApp.http
      .post('/api/auth/register')
      .set('X-Client', 'app')
      .send({
        email: EMAIL,
        password: PASSWORD,
        nickname: '小明',
        code: testApp.email.lastCode(),
        termsVersion: LEGAL_VERSION,
      })
      .expect(201)
    const tokens = res.body as Tokens

    expect(amrOf(tokens.accessToken)).toBeUndefined()
    expect(await status(tokens.refreshToken)).toMatchObject({ totpEnabled: false, mfa: false })
  })

  it('关闭后重开：曾通过的会话续期没有 amr', async () => {
    await insertUser()
    const first = await session()
    const { secret, recoveryCodes } = await enable(first.refreshToken)
    const passed = await session({ code: codeFor(secret) })
    expect(amrOf(passed.accessToken)).toEqual(AMR)

    await manage('disable', first.refreshToken, {
      password: PASSWORD,
      code: recoveryCodes[0],
    }).expect(200)
    await enable(first.refreshToken)

    expect(amrOf(await refresh(passed.refreshToken))).toBeUndefined()
    expect(await status(passed.refreshToken)).toMatchObject({ totpEnabled: true, mfa: false })
  })

  it('关闭两步验证：续期读到会话之后两步验证被关闭，新令牌没有 amr', async () => {
    await insertUser()
    const first = await session()
    const { secret, recoveryCodes } = await enable(first.refreshToken)
    const passed = await session({ code: codeFor(secret) })
    const extend = hold(testApp.app.get(SessionRepository), 'extend')
    const pending = refresh(passed.refreshToken)
    await extend.reached

    await manage('disable', first.refreshToken, {
      password: PASSWORD,
      code: recoveryCodes[0],
    }).expect(200)
    extend.release()

    expect(amrOf(await pending)).toBeUndefined()
  })

  it('两步验证状态跟随会话：带码登录途中两步验证被关闭，会话不算通过', async () => {
    await insertUser()
    const first = await session()
    const { secret } = await enable(first.refreshToken)
    const insert = hold(testApp.app.get(SessionRepository), 'insertIfUnchanged')
    const pending = loginApp({ code: codeFor(secret) }).then((res) => res)
    await insert.reached

    // 关闭事务已持有账号锁、还没提交时，登录才开始插入会话
    const blocker = await lockRows('SELECT 1 FROM totp_recovery_codes FOR UPDATE')
    const disabling = manage('disable', first.refreshToken, {
      password: PASSWORD,
      code: codeFor(secret, 1),
    }).then((res) => res)
    await waitForLockWaiters(testApp.dataSource, 1)
    insert.release()
    await waitForLockWaiters(testApp.dataSource, 2)
    await blocker.commitTransaction()

    expect((await disabling).status).toBe(200)
    const res = await pending
    expect(res.status).toBe(200)
    expect(amrOf((res.body as Tokens).accessToken)).toBeUndefined()
    expect(await mfaMarks()).toEqual([false, false])
    await enable(first.refreshToken)
    expect(amrOf(await refresh((res.body as Tokens).refreshToken))).toBeUndefined()
  })

  it('开启后登录需要验证码：只带密码的登录途中两步验证被开启，不建会话也不清失败计数', async () => {
    const userId = await insertUser()
    const first = await session()
    const setup = await manage('setup', first.refreshToken, { password: PASSWORD }).expect(200)
    const { secret } = setup.body as { secret: string }
    await query('UPDATE users SET failed_login_count = 4 WHERE id = $1', [userId])

    // 开启事务停在给本会话写 mfa_at 那一步，此时 enabled_at 还没提交
    const blocker = await lockRows('SELECT 1 FROM auth_sessions FOR UPDATE')
    const enabling = manage('enable', first.refreshToken, { code: codeFor(secret) }).then(
      (res) => res,
    )
    await waitForLockWaiters(testApp.dataSource, 1)
    const pending = loginApp().then((res) => res)
    await waitForLockWaiters(testApp.dataSource, 2)
    await blocker.commitTransaction()

    expect((await enabling).status).toBe(200)
    const res = await pending
    expect(res.status).toBe(401)
    expect(res.body).toMatchObject({ statusCode: 401, mfaRequired: true })
    expect(res.body).not.toHaveProperty('accessToken')
    expect(await mfaMarks()).toEqual([true])
    expect(
      await query('SELECT failed_login_count AS count FROM users WHERE id = $1', [userId]),
    ).toEqual([{ count: 4 }])
  })
})

describe('关闭两步验证', () => {
  it('关闭成功：两个通过的会话续期都没有 amr，只凭密码即可登录', async () => {
    await insertUser()
    const first = await session()
    const { secret, recoveryCodes } = await enable(first.refreshToken)
    const second = await session({ code: codeFor(secret) })

    await manage('disable', first.refreshToken, {
      password: PASSWORD,
      code: recoveryCodes[0],
    }).expect(200)

    for (const { refreshToken } of [first, second]) {
      expect(amrOf(await refresh(refreshToken))).toBeUndefined()
      expect(await status(refreshToken)).toMatchObject({ totpEnabled: false, mfa: false })
    }
    expect(amrOf((await session()).accessToken)).toBeUndefined()
  })
})

describe('重置密码与注销不绕过两步验证', () => {
  it('重置后仍要验证码：旧会话续期 401，只凭新密码登录要验证码', async () => {
    await insertUser()
    const first = await session()
    await enable(first.refreshToken)
    await testApp.http
      .post('/api/auth/email/send-code')
      .send({ email: EMAIL, purpose: 'reset_password' })
      .expect(200)
    await testApp.http
      .post('/api/auth/password/reset')
      .send({ email: EMAIL, code: testApp.email.lastCode(), newPassword: NEW_PASSWORD })
      .expect(200)

    expect((await loginApp({ password: NEW_PASSWORD }).expect(401)).body).toMatchObject({
      mfaRequired: REQUIRED.mfaRequired,
    })
    await testApp.http
      .post('/api/auth/refresh')
      .set('X-Client', 'app')
      .send({ refreshToken: first.refreshToken })
      .expect(401)
  })

  it('注销删干净：两张表没有旧账号的行，同一邮箱重新注册未开启', async () => {
    const userId = await insertUser()
    const first = await session()
    await enable(first.refreshToken)

    await testApp.http
      .post('/api/auth/account/delete')
      .set('X-Client', 'app')
      .send({ refreshToken: first.refreshToken })
      .expect(200)

    for (const table of ['user_totp', 'totp_recovery_codes']) {
      expect(await query(`SELECT 1 FROM ${table} WHERE user_id = $1`, [userId])).toEqual([])
    }
    await insertUser()
    const again = await session()
    expect(await status(again.refreshToken)).toMatchObject({ totpEnabled: false, mfa: false })
  })
})
