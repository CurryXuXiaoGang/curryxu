import { randomUUID } from 'node:crypto'
import { Client } from 'pg'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { AccountEventDispatcher } from '../../src/account-events/account-event.dispatcher'
import { AccountEventRepository } from '../../src/account-events/account-event.repository'
import { hashPassword } from '../../src/auth/password.util'
import { VerificationCodeRepository } from '../../src/codes/verification-code.repository'
import { VerificationCodeService } from '../../src/codes/verification-code.service'
import { captureOutput } from '../capture-output'
import { FakeEventSender } from './fake-event-sender'
import { hold, releaseHolds } from './gate'
import { createDatabase, databaseConfig, startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const NICKNAME = '小明同学'
const PASSWORD = 'Passw0rd1'
const TERMS = LEGAL_VERSION
const URL = 'http://localhost:5173/api/internal/account-events'
const BLOG_URL = 'http://localhost:3001/api/v1/internal/account-events'
const HOUR_MS = 3600_000
const DAY_MS = 24 * HOUR_MS
const TABLES = [
  'users',
  'auth_sessions',
  'auth_verification_codes',
  'auth_email_quota',
  'account_events',
]
const INSERT_EVENT = `INSERT INTO account_events (id, user_id, type, target, next_attempt_at)
  VALUES ($1, $2, 'account.deleted', $4, $3)`

let testApp: TestApp
let dispatcher: AccountEventDispatcher
let passwordHash: string

beforeAll(async () => {
  testApp = await startTestApp()
  dispatcher = testApp.app.get(AccountEventDispatcher)
  passwordHash = await hashPassword(PASSWORD)
})
afterAll(async () => {
  await testApp?.close()
})
beforeEach(async () => {
  await clearTables(testApp)
  // 排在后面的这次扫描返回时，上一个用例留下的发送也做完了
  await dispatcher.scan()
  testApp.events.reset()
  testApp.email.reset()
})
afterEach(() => {
  releaseHolds()
  vi.restoreAllMocks()
})

async function clearTables(app: TestApp): Promise<void> {
  await app.dataSource.query('TRUNCATE users, auth_verification_codes, auth_email_quota CASCADE')
  await app.dataSource.query('TRUNCATE account_events')
}

async function insertUser(app = testApp): Promise<string> {
  const rows = await app.dataSource.query<{ id: string }[]>(
    `INSERT INTO users (email, password_hash, nickname, terms_version)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [EMAIL, passwordHash, NICKNAME, TERMS],
  )
  return rows[0].id
}

async function newToken(app = testApp): Promise<string> {
  const res = await app.http
    .post('/api/auth/login')
    .set('X-Client', 'app')
    .send({ email: EMAIL, password: PASSWORD })
    .expect(200)
  return (res.body as { refreshToken: string }).refreshToken
}

function deleteRequest(refreshToken: string, app = testApp) {
  return app.http.post('/api/auth/account/delete').set('X-Client', 'app').send({ refreshToken })
}

// 注销并等它触发的那次发送做完，之后推进时钟才不会和它交错
async function deleteAccount(app = testApp): Promise<string> {
  const userId = await insertUser(app)
  await deleteRequest(await newToken(app), app).expect(200)
  await app.app.get(AccountEventDispatcher).scan()
  return userId
}

async function scanAfter(ms: number, app = testApp): Promise<void> {
  app.clock.advance(ms)
  await app.app.get(AccountEventDispatcher).scan()
}

async function insertEvent(
  userId: string,
  nextAttemptAt: Date,
  target = 'mysecretary',
): Promise<string> {
  const id = randomUUID()
  await testApp.dataSource.query(INSERT_EVENT, [id, userId, nextAttemptAt, target])
  return id
}

function eventRows() {
  return testApp.dataSource.query<{ id: string; user_id: string; attempts: number }[]>(
    'SELECT id, user_id, attempts FROM account_events ORDER BY user_id, target',
  )
}

function claims(token: string) {
  const payload = Buffer.from(token.split('.')[1], 'base64url').toString()
  return JSON.parse(payload) as { jti: string; sub: string; iat: number; aud: string }
}

function sentTo(url: string, app = testApp) {
  return app.events.sent.filter((sent) => sent.url === url).map(({ token }) => claims(token))
}

function targetRows() {
  return testApp.dataSource.query<{ target: string; attempts: number }[]>(
    'SELECT target, attempts FROM account_events ORDER BY target',
  )
}

async function tableTexts(): Promise<Record<string, string[]>> {
  const texts: Record<string, string[]> = {}
  for (const table of TABLES) {
    const rows = await testApp.dataSource.query<{ row: string }[]>(
      `SELECT row_to_json(t)::text AS row FROM ${table} t`,
    )
    texts[table] = rows.map(({ row }) => row)
  }
  return texts
}

describe('注销通知不丢失', () => {
  it('立即送达', async () => {
    testApp.events.result = { ok: true }
    const userId = await insertUser()
    const token = await newToken()
    const trigger = vi.spyOn(dispatcher, 'trigger')

    await deleteRequest(token).expect(200)

    // 不推进时钟、不手动扫描
    await vi.waitFor(() => expect(testApp.events.sent).toHaveLength(2))
    expect(testApp.events.sent.map(({ url }) => url).sort()).toEqual([BLOG_URL, URL].sort())
    expect(claims(testApp.events.sent[0].token).sub).toBe(userId)
    expect(trigger).toHaveBeenCalledTimes(1)
  })

  it('立即送达：接口不等发送结果', async () => {
    testApp.events.result = { ok: true }
    await insertUser()
    const token = await newToken()
    const held = hold(testApp.events, 'send')

    await deleteRequest(token).expect(200)

    await held.reached
    expect(await eventRows()).toHaveLength(2)
    held.release()
    await dispatcher.scan()
    expect(await eventRows()).toEqual([])
  })

  it('接口上线前注销的补送到', async () => {
    await deleteAccount()
    await scanAfter(3 * DAY_MS)
    expect(testApp.events.sent).toHaveLength(4)

    testApp.events.result = { ok: true }
    await scanAfter(HOUR_MS)

    expect(testApp.events.sent).toHaveLength(6)
    expect(await eventRows()).toEqual([])
    await scanAfter(HOUR_MS)
    expect(testApp.events.sent).toHaveLength(6)
  })

  it.each([
    ['重定向', { ok: false, httpStatus: 302 } as const],
    ['超时', { ok: false, errorName: 'TimeoutError' } as const],
  ])('重定向和超时算失败（%s）', async (_name, result) => {
    testApp.events.result = result
    await deleteAccount()
    expect(testApp.events.sent).toHaveLength(2)

    await scanAfter(29_000)
    expect(testApp.events.sent).toHaveLength(2)
    await scanAfter(1000)

    for (const url of [URL, BLOG_URL]) {
      const [first, second] = sentTo(url)
      expect(second.jti).toBe(first.jti)
      expect(second.iat).toBeGreaterThan(first.iat)
    }
    expect(await eventRows()).toMatchObject([{ attempts: 2 }, { attempts: 2 }])
  })

  it('注销通知不丢失：被别人锁住的行跳过', async () => {
    testApp.events.result = { ok: true }
    // 一小时后才到期，定时器插进来的扫描碰不到
    const later = new Date(testApp.clock.now().getTime() + HOUR_MS)
    const locked = await insertEvent('101', later)
    const free = await insertEvent('102', later)

    const runner = testApp.dataSource.createQueryRunner()
    try {
      await runner.startTransaction()
      await runner.query('SELECT 1 FROM account_events WHERE id = $1 FOR UPDATE', [locked])
      await scanAfter(2 * HOUR_MS)

      expect(testApp.events.sent.map(({ token }) => claims(token).jti)).toEqual([free])
    } finally {
      if (runner.isTransactionActive) await runner.rollbackTransaction()
      await runner.release()
    }
    expect((await eventRows()).map(({ id }) => id)).toEqual([locked])
  })

  it('注销通知不丢失：一条抛异常不影响其余', async () => {
    testApp.events.result = { ok: true }
    const later = new Date(testApp.clock.now().getTime() + HOUR_MS)
    await insertEvent('101', later)
    await insertEvent('102', later)
    vi.spyOn(testApp.events, 'send').mockRejectedValueOnce(new Error('boom'))

    await scanAfter(2 * HOUR_MS)

    expect(await eventRows()).toMatchObject([{ attempts: 1 }])
  })

  it('注销通知不丢失：扫描时数据库出错只记日志', async () => {
    await insertEvent('101', new Date(testApp.clock.now().getTime() + HOUR_MS))
    await testApp.dataSource.query(`
      CREATE FUNCTION fail_claim() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'boom'; END $$
    `)
    try {
      await testApp.dataSource.query(`
        CREATE TRIGGER fail_claim BEFORE UPDATE ON account_events
        FOR EACH ROW EXECUTE FUNCTION fail_claim()
      `)
      const output = captureOutput()

      await scanAfter(2 * HOUR_MS)

      expect(output.text()).toContain('account_event_scan_failed')
      expect(testApp.events.sent).toEqual([])
    } finally {
      vi.restoreAllMocks()
      await testApp.dataSource.query('DROP FUNCTION fail_claim() CASCADE')
    }
  })

  it('注销通知不丢失：删行和记失败同时核对用户编号', async () => {
    const now = testApp.clock.now()
    const id = await insertEvent('101', new Date(now.getTime() + HOUR_MS))
    const repository = testApp.app.get(AccountEventRepository)

    await repository.remove({ id, userId: '102' })
    await repository.markFailed({ id, userId: '102' }, 5, now, now)

    expect(await eventRows()).toEqual([{ id, user_id: '101', attempts: 0 }])
  })

  it('重启后继续', async () => {
    const first = await startTestApp()
    let restarted: TestApp | undefined
    try {
      await deleteAccount(first)
      expect(first.events.sent).toHaveLength(2)
      const original = first.events.sent.map(({ token }) => claims(token).jti).sort()
      await first.close()

      const events = new FakeEventSender()
      events.result = { ok: true }
      restarted = await startTestApp({ database: first.database, events })
      // 新应用的时钟从真实时间起，31 秒足够越过 30 秒的退避
      await scanAfter(31_000, restarted)

      expect(events.sent.map(({ token }) => claims(token).jti).sort()).toEqual(original)
      expect(await restarted.dataSource.query('SELECT 1 FROM account_events')).toEqual([])
    } finally {
      await restarted?.close()
    }
  })

  it('重启后继续：启动时立即扫', async () => {
    const database = await createDatabase()
    const { name, ...connection } = databaseConfig(database)
    const client = new Client({ ...connection, database: name })
    await client.connect()
    try {
      await client.query(INSERT_EVENT, [
        randomUUID(),
        '101',
        new Date(Date.now() - 60_000),
        'mysecretary',
      ])
    } finally {
      await client.end()
    }
    const events = new FakeEventSender()
    events.result = { ok: true }

    const app = await startTestApp({ database, events })
    try {
      // 默认等 1 秒，早于 10 秒的定时器
      await vi.waitFor(() => expect(events.sent).toHaveLength(1))
    } finally {
      await app.close()
    }
  })
})

describe('按目标发送账号事件', () => {
  it('按目标发送账号事件：地址与受众', async () => {
    testApp.events.result = { ok: true }
    const userId = await deleteAccount()

    const [secretary] = sentTo(URL)
    const [blog] = sentTo(BLOG_URL)

    expect(testApp.events.sent).toHaveLength(2)
    expect(secretary).toMatchObject({ aud: 'mysecretary-events', sub: userId })
    expect(blog).toMatchObject({ aud: 'blog-events', sub: userId })
    expect(blog.jti).not.toBe(secretary.jti)
  })

  it('按目标发送账号事件：一边失败一边成功', async () => {
    testApp.events.resultFor = { [URL]: { ok: true }, [BLOG_URL]: { ok: false, httpStatus: 500 } }
    await deleteAccount()
    expect(await targetRows()).toEqual([{ target: 'blog', attempts: 1 }])

    await scanAfter(30_000)

    expect(sentTo(URL)).toHaveLength(1)
    const [first, second] = sentTo(BLOG_URL)
    expect(second.jti).toBe(first.jti)
  })

  it('按目标发送账号事件：一边超时', async () => {
    testApp.events.resultFor = {
      [URL]: { ok: false, errorName: 'TimeoutError' },
      [BLOG_URL]: { ok: true },
    }

    await deleteAccount()

    expect(await targetRows()).toEqual([{ target: 'mysecretary', attempts: 1 }])
    await scanAfter(30_000)
    expect(sentTo(URL)).toHaveLength(2)
    expect(sentTo(BLOG_URL)).toHaveLength(1)
  })

  it.each(['weibo', 'constructor'])('按目标发送账号事件：不认识的目标（%s）', async (target) => {
    testApp.events.result = { ok: true }
    const later = new Date(testApp.clock.now().getTime() + HOUR_MS)
    await insertEvent('101', later, target)
    const known = await insertEvent('102', later, 'blog')
    const output = captureOutput()

    await scanAfter(2 * HOUR_MS)

    expect(testApp.events.sent.map(({ url }) => url)).toEqual([BLOG_URL])
    expect(sentTo(BLOG_URL)[0].jti).toBe(known)
    expect(await targetRows()).toEqual([{ target, attempts: 1 }])
    // 插入时 created_at 取数据库时间，推进两小时后已算卡住
    expect(output.text()).toContain('"errorName":"UnknownTarget"')
  })
})

describe('通知送达后删除记录', () => {
  it('送达后不留记录', async () => {
    testApp.events.result = { ok: true }
    const userId = await insertUser()
    const token = await newToken()
    await testApp.http
      .post('/api/auth/email/send-code')
      .send({ email: EMAIL, purpose: 'reset_password' })
      .expect(200)

    await deleteRequest(token).expect(200)
    await dispatcher.scan()

    expect(testApp.events.sent).toHaveLength(2)
    const texts = await tableTexts()
    expect(texts.account_events).toEqual([])
    for (const [table, rows] of Object.entries(texts)) {
      for (const text of rows) {
        const row = JSON.parse(text) as { id: unknown; user_id?: unknown }
        expect(text, table).not.toContain(EMAIL)
        expect(text, table).not.toContain(NICKNAME)
        expect(String(row.user_id), table).not.toBe(userId)
        if (table === 'users') expect(String(row.id)).not.toBe(userId)
      }
    }
  })

  it('送达前只留编号', async () => {
    const userId = await deleteAccount()

    const texts = await tableTexts()

    expect(texts.account_events).toHaveLength(2)
    for (const row of texts.account_events) {
      expect(JSON.parse(row)).toMatchObject({ user_id: Number(userId) })
    }
    expect(texts.users).toEqual([])
    expect(texts.auth_sessions).toEqual([])
    const all = Object.values(texts).flat().join('\n')
    expect(all).not.toContain(EMAIL)
    expect(all).not.toContain(NICKNAME)
  })

  it('通知送达后删除记录：注销时有在途的发码请求', async () => {
    testApp.events.result = { ok: true }
    const userId = await insertUser()
    const token = await newToken()
    // 拦在落库之前：邮件已经发出，验证码记录还没写
    const held = hold(testApp.app.get(VerificationCodeRepository), 'replace')
    // supertest 的请求到 then 时才发出
    const sending = Promise.resolve(
      testApp.http
        .post('/api/auth/email/send-code')
        .send({ email: EMAIL, purpose: 'reset_password' })
        .then((res) => res),
    )
    await held.reached

    await deleteRequest(token).expect(200)
    await dispatcher.scan()
    held.release()
    expect((await sending).status).toBe(200)

    const texts = await tableTexts()
    expect(texts.account_events).toEqual([])
    expect(texts.users).toEqual([])
    expect(texts.auth_sessions).toEqual([])
    expect(texts.auth_verification_codes).toHaveLength(1)
    const all = Object.values(texts).flat()
    expect(all.filter((row) => row.includes(EMAIL))).toEqual(texts.auth_verification_codes)
    expect(all.join('\n')).not.toContain(NICKNAME)
    expect(
      all.map((row) => String((JSON.parse(row) as { user_id?: unknown }).user_id)),
    ).not.toContain(userId)

    testApp.clock.advance(DAY_MS + 1000)
    await testApp.app.get(VerificationCodeService).purgeOld()

    expect((await tableTexts()).auth_verification_codes).toEqual([])
  })
})

describe('通知长期失败可见', () => {
  function stuckLines(lines: string[]): Record<string, unknown>[] {
    return lines.flatMap((line) => {
      try {
        const entry = JSON.parse(line) as Record<string, unknown>
        return entry.event === 'account_event_stuck' ? [entry] : []
      } catch {
        return []
      }
    })
  }

  it('超过 1 小时', async () => {
    const userId = await deleteAccount()
    const output = captureOutput()

    await scanAfter(3601_000)

    const found = stuckLines(output.lines())
    expect(found.map(({ target }) => target).sort()).toEqual(['blog', 'mysecretary'])
    const ids = (await eventRows()).map(({ id }) => id)
    for (const entry of found) {
      expect(entry).toMatchObject({ level: 'error', attempts: 2, httpStatus: 404 })
      expect(ids).toContain(entry.eventId)
      expect(entry.ageSeconds).toBeGreaterThanOrEqual(3601)
      expect(Object.keys(entry)).not.toContain('userId')
      expect(Object.values(entry).map(String)).not.toContain(userId)
    }
    for (const secret of [...testApp.events.sent.map(({ token }) => token), EMAIL, NICKNAME]) {
      expect(output.text()).not.toContain(secret)
    }
  })

  it('超过 1 小时：记失败写库出错也照样报', async () => {
    await deleteAccount()
    // 只在改 attempts 时失败，领取事件的那次更新不受影响
    await testApp.dataSource.query(`
      CREATE FUNCTION fail_mark() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'boom'; END $$
    `)
    try {
      await testApp.dataSource.query(`
        CREATE TRIGGER fail_mark BEFORE UPDATE ON account_events
        FOR EACH ROW WHEN (OLD.attempts IS DISTINCT FROM NEW.attempts)
        EXECUTE FUNCTION fail_mark()
      `)
      const output = captureOutput()

      await scanAfter(3601_000)

      expect(output.text()).toContain('account_event_scan_failed')
      expect(stuckLines(output.lines())).toMatchObject([
        { attempts: 2, httpStatus: 404 },
        { attempts: 2, httpStatus: 404 },
      ])
    } finally {
      vi.restoreAllMocks()
      await testApp.dataSource.query('DROP FUNCTION fail_mark() CASCADE')
    }
  })

  it('通知长期失败可见：只有博客卡住', async () => {
    testApp.events.resultFor = { [URL]: { ok: true }, [BLOG_URL]: { ok: false, httpStatus: 500 } }
    const userId = await deleteAccount()
    const output = captureOutput()

    await scanAfter(3601_000)

    expect(stuckLines(output.lines())).toMatchObject([{ target: 'blog', httpStatus: 500 }])
    for (const line of output.lines()) expect(line).not.toContain(`"${userId}"`)
    expect(output.text()).not.toMatch(/userId|user_id/)
    for (const { token } of testApp.events.sent) expect(output.text()).not.toContain(token)
  })

  it('1 小时内不报', async () => {
    await deleteAccount()
    const output = captureOutput()

    await scanAfter(31_000)

    expect(testApp.events.sent).toHaveLength(4)
    expect(stuckLines(output.lines())).toEqual([])
  })
})
