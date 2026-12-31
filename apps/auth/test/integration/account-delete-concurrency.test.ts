import type { Response } from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { AccountEventRepository } from '../../src/account-events/account-event.repository'
import { AccountDeletionRepository } from '../../src/auth/account-deletion.repository'
import { hashPassword } from '../../src/auth/password.util'
import { SessionService } from '../../src/sessions/session.service'
import { hold, releaseHolds, waitForLockWaiters } from './gate'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const PASSWORD = 'Passw0rd1'
const NEW_PASSWORD = 'newpass123'
const TERMS = LEGAL_VERSION
const DAY_MS = 24 * 3600_000
// 注销在最后一步插事件时等在这把锁上：账号和会话已经删掉，但还没提交
const BEFORE_COMMIT = 'LOCK TABLE account_events IN EXCLUSIVE MODE'

let testApp: TestApp
let passwordHash: string

beforeAll(async () => {
  testApp = await startTestApp()
  // 扫描也要改 account_events：表被锁住时它会多出一个等锁者，下面按个数等锁就对不上
  vi.spyOn(testApp.app.get(AccountEventRepository), 'claimDue').mockResolvedValue([])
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
  await testApp.dataSource.query(
    'INSERT INTO users (email, password_hash, terms_version) VALUES ($1, $2, $3)',
    [EMAIL, passwordHash, TERMS],
  )
})
afterEach(releaseHolds)

function loginApp(password = PASSWORD) {
  return testApp.http
    .post('/api/auth/login')
    .set('X-Client', 'app')
    .send({ email: EMAIL, password })
}

async function newToken(): Promise<string> {
  const res = await loginApp().expect(200)
  return (res.body as { refreshToken: string }).refreshToken
}

function refreshApp(refreshToken: string) {
  return testApp.http.post('/api/auth/refresh').set('X-Client', 'app').send({ refreshToken })
}

function deleteApp(refreshToken: string) {
  return testApp.http.post('/api/auth/account/delete').set('X-Client', 'app').send({ refreshToken })
}

function webPost(path: string, refreshToken: string) {
  return testApp.http.post(path).set('Cookie', `cx_refresh=${refreshToken}`)
}

async function resetRequest() {
  await testApp.http
    .post('/api/auth/email/send-code')
    .send({ email: EMAIL, purpose: 'reset_password' })
    .expect(200)
  const code = testApp.email.lastCode()
  return () =>
    testApp.http
      .post('/api/auth/password/reset')
      .send({ email: EMAIL, code, newPassword: NEW_PASSWORD })
}

// supertest 的请求到 then 时才发出
function send<T>(request: PromiseLike<T>): Promise<T> {
  return Promise.resolve(request.then((res) => res))
}

/** 另开事务占住锁，start 把请求发出并确认都在等锁，提交后返回各请求的响应 */
async function whileLocked<T>(lockSql: string, start: () => Promise<Promise<T>[]>): Promise<T[]> {
  const runner = testApp.dataSource.createQueryRunner()
  try {
    await runner.startTransaction()
    await runner.query(lockSql)
    const pending = await start()
    await runner.commitTransaction()
    return await Promise.all(pending)
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction()
    await runner.release()
  }
}

// 返回 [注销的响应, 对手的响应]
function deleteThenRival(refreshToken: string, rival: () => PromiseLike<Response>) {
  return whileLocked(BEFORE_COMMIT, async () => {
    const deleting = send<Response>(deleteApp(refreshToken))
    await waitForLockWaiters(testApp.dataSource, 1)
    const competing = send(rival())
    await waitForLockWaiters(testApp.dataSource, 2)
    return [deleting, competing]
  })
}

async function count(
  table: 'users' | 'auth_sessions' | 'auth_verification_codes' | 'account_events',
): Promise<number> {
  const rows = await testApp.dataSource.query<unknown[]>(`SELECT 1 FROM ${table}`)
  return rows.length
}

// 每个目标恰好一条，也就是各只对应一个事件编号
async function eventTargets(): Promise<string[]> {
  const rows = await testApp.dataSource.query<{ target: string }[]>(
    'SELECT target FROM account_events ORDER BY target',
  )
  return rows.map(({ target }) => target)
}

function cookiesOf(res: { get(name: 'Set-Cookie'): string[] | undefined }): string[] {
  return [...(res.get('Set-Cookie') ?? [])].sort()
}

function expectBothCleared(res: Parameters<typeof cookiesOf>[0]) {
  const cookies = cookiesOf(res)
  expect(cookies).toHaveLength(2)
  expect(cookies[0]).toMatch(/^cx_access=;.*Expires=Thu, 01 Jan 1970/)
  expect(cookies[1]).toMatch(/^cx_refresh=;.*Expires=Thu, 01 Jan 1970/)
}

describe('注销与并发操作', () => {
  it('注销与并发操作：同时注销两次', async () => {
    const first = await newToken()
    const second = await newToken()

    const results = await whileLocked('SELECT 1 FROM users FOR UPDATE', async () => {
      const pending = [send(deleteApp(first)), send(deleteApp(second))]
      await waitForLockWaiters(testApp.dataSource, 2)
      return pending
    })

    expect(results.map((res) => res.status).sort()).toEqual([200, 401])
    expect(await count('users')).toBe(0)
    expect(await eventTargets()).toEqual(['blog', 'mysecretary'])
  })

  it('注销时正在续期：续期先续上', async () => {
    const token = await newToken()
    const held = hold(testApp.app.get(SessionService), 'signAccessToken')
    const refreshing = send(refreshApp(token))
    await held.reached

    await deleteApp(token).expect(200)
    held.release()

    expect((await refreshing).status).toBe(200)
    await refreshApp(token).expect(401)
  })

  it('注销时正在续期：注销先拿到锁', async () => {
    const token = await newToken()

    const [deleted, refreshed] = await deleteThenRival(token, () =>
      webPost('/api/auth/refresh', token),
    )

    expect(deleted.status).toBe(200)
    expect(refreshed.status).toBe(401)
    // 两个都是清除用的空 Cookie，没有下发新的 cx_access
    expectBothCleared(refreshed)
    await refreshApp(token).expect(401)
  })

  it('注销时正在登录：登录先建出会话', async () => {
    const token = await newToken()
    const held = hold(testApp.app.get(SessionService), 'signAccessToken')
    const loggingIn = send(loginApp())
    await held.reached

    await deleteApp(token).expect(200)
    held.release()

    const res = await loggingIn
    expect(res.status).toBe(200)
    await refreshApp((res.body as { refreshToken: string }).refreshToken).expect(401)
  })

  it('注销时正在登录：注销先拿到锁', async () => {
    const token = await newToken()

    const [deleted, login] = await deleteThenRival(token, () => loginApp())

    expect(deleted.status).toBe(200)
    expect(login.status).toBe(401)
    expect(login.body).toMatchObject({ message: '邮箱或密码错误' })
    expect(await count('auth_sessions')).toBe(0)
  })

  it('注销与并发操作：重置密码在后', async () => {
    const token = await newToken()
    const reset = await resetRequest()

    const [deleted, resetRes] = await deleteThenRival(token, reset)

    expect(deleted.status).toBe(200)
    // 验证码记录已随注销删掉，重置不改任何行
    expect(resetRes.status).toBe(400)
    expect(resetRes.body).toMatchObject({ message: '验证码错误或已过期' })
    expect(await count('users')).toBe(0)
    expect(await count('auth_sessions')).toBe(0)
    expect(await count('auth_verification_codes')).toBe(0)
    expect(await eventTargets()).toEqual(['blog', 'mysecretary'])
  })

  it('注销与并发操作：重置密码在先', async () => {
    const token = await newToken()
    const reset = await resetRequest()
    const held = hold(testApp.app.get(AccountDeletionRepository), 'deleteAccount')
    const deleting = send(deleteApp(token))
    await held.reached

    await reset().expect(200)
    held.release()

    expect((await deleting).status).toBe(401)
    await loginApp(NEW_PASSWORD).expect(200)
    expect(await count('account_events')).toBe(0)
  })

  it('注销与并发操作：同时退出', async () => {
    const token = await newToken()

    const results = await deleteThenRival(token, () =>
      testApp.http.post('/api/auth/logout').set('X-Client', 'app').send({ refreshToken: token }),
    )

    expect(results.map((res) => res.status)).toEqual([200, 200])
    expect(await count('users')).toBe(0)
  })

  it('注销与并发操作：同时确认协议', async () => {
    const token = await newToken()

    const [deleted, agreed] = await deleteThenRival(token, () =>
      webPost('/api/auth/terms/agree', token).send({ version: TERMS }),
    )

    expect(deleted.status).toBe(200)
    expect(agreed.status).toBe(401)
    expectBothCleared(agreed)
  })
})

describe('注销需要有效会话', () => {
  // 服务层已经读过一次会话，这里改的状态只有锁内重查能发现
  async function deleteAfter(change: () => unknown) {
    const token = await newToken()
    const held = hold(testApp.app.get(AccountDeletionRepository), 'deleteAccount')
    const deleting = send(deleteApp(token))
    await held.reached

    await change()
    held.release()

    expect((await deleting).status).toBe(401)
    expect(await count('users')).toBe(1)
    expect(await count('auth_sessions')).toBe(1)
    expect(await count('account_events')).toBe(0)
  }

  it('注销需要有效会话：读到会话后、删除前账号被封禁', async () => {
    await deleteAfter(() => testApp.dataSource.query('UPDATE users SET status = 3'))
  })

  it('注销需要有效会话：读到会话后、删除前会话到期', async () => {
    await deleteAfter(() => testApp.clock.advance(30 * DAY_MS))
  })
})
