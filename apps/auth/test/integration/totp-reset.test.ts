import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { hashPassword } from '../../src/auth/password.util'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { stepOf, totpAt } from '../../src/totp/totp.util'
import { waitForLockWaiters } from './gate'
import { databaseConfig, startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const OTHER = 'bob@example.com'
const PASSWORD = 'abc12345'
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const APP_ROOT = resolve(__dirname, '../..')
// 清除进程用这个名字连库，数据库里只有它会停在闸门上
const CLEAR_APP = 'totp-reset-under-test'

const run = promisify(execFile)

let testApp: TestApp
let outDir: string

// 运维任务跑的是编译后的独立程序，这里编译出来原样执行，才测得到退出码和日志
beforeAll(async () => {
  testApp = await startTestApp()
  outDir = mkdtempSync(join(APP_ROOT, 'node_modules', '.totp-reset-'))
  await run(
    process.execPath,
    [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.build.json', '--outDir', outDir],
    { cwd: APP_ROOT },
  )
}, 120_000)
afterAll(async () => {
  if (outDir) rmSync(outDir, { recursive: true, force: true })
  await testApp?.close()
})
beforeEach(async () => {
  await testApp.dataSource.query('TRUNCATE users CASCADE')
})

function emailHash(email: string): string {
  return createHash('sha256').update(email).digest('hex')
}

async function reset(
  hash: string | undefined,
  env: Record<string, string> = {},
): Promise<{ code: number; output: string }> {
  const db = databaseConfig(testApp.database)
  const options = {
    env: {
      APP_ENV: 'local',
      DB_HOST: db.host,
      DB_PORT: String(db.port),
      DB_USER: db.user,
      DB_PASSWORD: db.password,
      DB_NAME: db.name,
      ...(hash === undefined ? {} : { TOTP_RESET_EMAIL_SHA256: hash }),
      ...env,
    },
  }
  try {
    const done = await run(process.execPath, [join(outDir, 'totp-reset.js')], options)
    return { code: 0, output: done.stdout + done.stderr }
  } catch (error) {
    const failed = error as { code: number; stdout: string; stderr: string }
    return { code: failed.code, output: failed.stdout + failed.stderr }
  }
}

async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return testApp.dataSource.query<T[]>(sql, params)
}

function login(email: string, code?: string) {
  return testApp.http
    .post('/api/auth/login')
    .set('X-Client', 'app')
    .send({ email, password: PASSWORD, code })
}

function refresh(refreshToken: string) {
  return testApp.http.post('/api/auth/refresh').set('X-Client', 'app').send({ refreshToken })
}

async function enabledUser(email: string) {
  const [{ id }] = await query<{ id: string }>(
    'INSERT INTO users (email, password_hash, terms_version) VALUES ($1, $2, $3) RETURNING id',
    [email, await hashPassword(PASSWORD), LEGAL_VERSION],
  )
  const { refreshToken } = (await login(email).expect(200)).body as { refreshToken: string }
  const manage = (path: string, body: object) =>
    testApp.http
      .post(`/api/auth/totp/${path}`)
      .set('Cookie', `cx_refresh=${refreshToken}`)
      .send(body)
  const { secret } = (await manage('setup', { password: PASSWORD }).expect(200)).body as {
    secret: string
  }
  const bits = [...secret].map((c) => BASE32.indexOf(c).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from(bits.match(/.{8}/g)?.map((byte) => parseInt(byte, 2)) ?? [])
  await manage('enable', { code: totpAt(key, stepOf(testApp.clock.now())) }).expect(200)
  return { id, refreshToken, key }
}

// 一个账号在库里的全部两步验证、会话和锁定状态
async function state(userId: string) {
  const [counts] = await query<Record<string, unknown>>(
    `SELECT (SELECT count(*)::int FROM user_totp WHERE user_id = $1) AS totp,
            (SELECT count(*)::int FROM totp_recovery_codes WHERE user_id = $1) AS codes,
            (SELECT count(*)::int FROM auth_sessions WHERE user_id = $1) AS sessions,
            failed_login_count AS failures, locked_until IS NOT NULL AS locked
       FROM users WHERE id = $1`,
    [userId],
  )
  return counts
}

async function lock(userId: string): Promise<void> {
  await query(
    `UPDATE users SET failed_login_count = 3, locked_until = now() + interval '15 minutes'
      WHERE id = $1`,
    [userId],
  )
}

// 清除进程是否正卡在账号行上，且挡住它的是停在闸门上的登录
async function clearBlockedByLogin(): Promise<boolean> {
  const rows = await query(
    `SELECT 1 FROM pg_stat_activity clear
       JOIN pg_locks row_lock ON row_lock.pid = clear.pid
        AND row_lock.locktype = 'tuple' AND row_lock.relation = 'users'::regclass
       JOIN pg_stat_activity login ON login.pid = ANY (pg_blocking_pids(clear.pid))
        AND login.wait_event = 'advisory'
      WHERE clear.application_name = $1`,
    [CLEAR_APP],
  )
  return rows.length > 0
}

// 每个用例要启动独立进程，全量并跑时默认的 5 秒不够
describe('运维清除两步验证', { timeout: 30_000 }, () => {
  it('找回账号：只凭密码可登录，旧会话续期 401，锁定解除，其他账号不变', async () => {
    const alice = await enabledUser(EMAIL)
    const bob = await enabledUser(OTHER)
    await lock(alice.id)
    await lock(bob.id)
    const bobBefore = await state(bob.id)

    const { code, output } = await reset(emailHash(EMAIL))

    expect(code).toBe(0)
    expect(await state(alice.id)).toEqual({
      totp: 0,
      codes: 0,
      sessions: 0,
      failures: 0,
      locked: false,
    })
    expect(await state(bob.id)).toEqual(bobBefore)
    expect(bobBefore).toEqual({ totp: 1, codes: 10, sessions: 1, failures: 3, locked: true })
    await refresh(alice.refreshToken).expect(401)
    await refresh(bob.refreshToken).expect(200)
    await login(EMAIL).expect(200)

    const lines = output.split('\n').filter(Boolean)
    expect(lines).toHaveLength(1)
    expect((JSON.parse(lines[0]) as { message: unknown }).message).toEqual({
      event: 'totp_cleared',
      userId: alice.id,
    })
    expect(output).not.toContain(EMAIL)
    expect(output).not.toContain(emailHash(EMAIL))
  })

  it('清除中途失败：整个事务回滚，什么都没改', async () => {
    const alice = await enabledUser(EMAIL)
    await lock(alice.id)
    const before = await state(alice.id)
    // 删会话是最后一步：让它失败时，前面解锁、删恢复码和密钥都已经执行过
    await query(`CREATE FUNCTION fail_delete() RETURNS trigger LANGUAGE plpgsql
                 AS $$ BEGIN RAISE EXCEPTION 'injected'; END $$`)
    await query(`CREATE TRIGGER fail_delete BEFORE DELETE ON auth_sessions
                 FOR EACH ROW EXECUTE FUNCTION fail_delete()`)
    try {
      const { code, output } = await reset(emailHash(EMAIL))

      expect(code).toBe(1)
      expect(output).toContain('totp_reset_failed')
      expect(output).not.toContain('totp_cleared')
      expect(await state(alice.id)).toEqual(before)
      expect(before).toEqual({ totp: 1, codes: 10, sessions: 1, failures: 3, locked: true })
    } finally {
      await query('DROP FUNCTION fail_delete() CASCADE')
    }
  })

  it('清除和登录并发：登录建出的会话不会留下来', async () => {
    const alice = await enabledUser(EMAIL)
    // 开启时用掉了当前时段的验证码
    testApp.clock.advance(30_000)
    const code = totpAt(alice.key, stepOf(testApp.clock.now()))
    // 两道闸门：清除停在改账号行之前（还没拿任何行锁），登录停在插入会话的那一刻
    // （账号已核对、事务没提交）。先等清除进程就位再发起登录，进程启动多慢都不会
    // 算进登录语句的 5 秒查询时限
    await query(`CREATE FUNCTION pause_clear() RETURNS trigger LANGUAGE plpgsql
                 AS $$ BEGIN
                   IF current_setting('application_name') = '${CLEAR_APP}' THEN
                     PERFORM pg_advisory_xact_lock(8);
                   END IF;
                   RETURN NULL;
                 END $$`)
    // 语句级触发器在锁住任何一行之前执行
    await query(`CREATE TRIGGER pause_clear BEFORE UPDATE ON users
                 FOR EACH STATEMENT EXECUTE FUNCTION pause_clear()`)
    await query(`CREATE FUNCTION pause_insert() RETURNS trigger LANGUAGE plpgsql
                 AS $$ BEGIN PERFORM pg_advisory_xact_lock(7); RETURN NEW; END $$`)
    await query(`CREATE TRIGGER pause_insert BEFORE INSERT ON auth_sessions
                 FOR EACH ROW EXECUTE FUNCTION pause_insert()`)
    const gate = testApp.dataSource.createQueryRunner()
    try {
      await gate.query('SELECT pg_advisory_lock(7), pg_advisory_lock(8)')
      const clearing = reset(emailHash(EMAIL), { PGAPPNAME: CLEAR_APP })
      await Promise.race([waitForLockWaiters(testApp.dataSource, 1), clearing])
      const signingIn = login(EMAIL, code).then((res) => res)
      await waitForLockWaiters(testApp.dataSource, 2)

      let cleared = false
      void clearing.then(() => (cleared = true))
      await gate.query('SELECT pg_advisory_unlock(8)')
      // 正确时清除在等账号行；不互斥时它会直接做完
      await vi.waitUntil(async () => cleared || (await clearBlockedByLogin()), {
        timeout: 20_000,
        interval: 10,
      })
      await gate.query('SELECT pg_advisory_unlock(7)')

      expect((await signingIn).status).toBe(200)
      expect((await clearing).code).toBe(0)
      expect(await state(alice.id)).toMatchObject({ totp: 0, codes: 0, sessions: 0 })
      const { refreshToken } = (await signingIn).body as { refreshToken: string }
      await refresh(refreshToken).expect(401)
    } finally {
      await gate.query('SELECT pg_advisory_unlock_all()')
      await gate.release()
      await query('DROP FUNCTION pause_insert() CASCADE')
      await query('DROP FUNCTION pause_clear() CASCADE')
    }
  })

  it('账号不存在：非零退出，不改任何数据', async () => {
    const alice = await enabledUser(EMAIL)
    await lock(alice.id)
    const before = await state(alice.id)

    const { code, output } = await reset(emailHash('nobody@example.com'))

    expect(code).toBe(1)
    expect(output).toContain('account_not_found')
    expect(output).not.toContain('totp_cleared')
    expect(await state(alice.id)).toEqual(before)
  })

  it('账号不存在：摘要缺失或格式不对时非零退出，只记变量名', async () => {
    const alice = await enabledUser(EMAIL)
    const before = await state(alice.id)

    const values = [undefined, '', EMAIL, emailHash(EMAIL).slice(1)]
    for (const { code, output } of await Promise.all(values.map((value) => reset(value)))) {
      expect(code).toBe(1)
      expect(output).toContain('TOTP_RESET_EMAIL_SHA256')
      expect(output).not.toContain(EMAIL)
    }
    expect(await state(alice.id)).toEqual(before)
  })

  it('运维清除两步验证：缺数据库配置时非零退出并指出变量名', async () => {
    const { code, output } = await reset(emailHash(EMAIL), { APP_ENV: 'production', DB_HOST: '' })

    expect(code).toBe(1)
    expect(output).toContain('DB_HOST')
  })
})
