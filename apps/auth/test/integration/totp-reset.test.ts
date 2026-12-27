import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { hashPassword } from '../../src/auth/password.util'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { stepOf, totpAt } from '../../src/totp/totp.util'
import { databaseConfig, startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const OTHER = 'bob@example.com'
const PASSWORD = 'abc12345'
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const APP_ROOT = resolve(__dirname, '../..')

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
  return { id, refreshToken }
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
