import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { hashPassword } from '../../src/auth/password.util'
import { TotpRepository } from '../../src/totp/totp.repository'
import { TotpService } from '../../src/totp/totp.service'
import { stepOf, totpAt } from '../../src/totp/totp.util'
import { captureOutput } from '../capture-output'
import { forwardedFor, startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const OTHER = 'bob@example.com'
const PASSWORD = 'Passw0rd1'
const BLOG = 'http://localhost:3001'
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const STEP_MS = 30_000
const BASE = '/api/auth/totp'

const UNAUTHORIZED = { statusCode: 401, message: 'refresh token 已过期，请重新登录' }
const WRONG_PASSWORD = { statusCode: 400, message: '密码错误' }
const CODE_REJECTED = { statusCode: 400, message: '验证码错误或已用过' }
const SETUP_EXPIRED = { statusCode: 400, message: '设置已过期，请重新开始' }
const ALREADY_ENABLED = { statusCode: 409, message: '两步验证已经开启' }
const NOT_ENABLED = { statusCode: 409, message: '两步验证没有开启' }

let testApp: TestApp
let service: TotpService
let passwordHash: string

beforeAll(async () => {
  testApp = await startTestApp()
  service = testApp.app.get(TotpService)
  passwordHash = await hashPassword(PASSWORD)
})
afterAll(async () => {
  await testApp?.close()
})
beforeEach(async () => {
  await testApp.dataSource.query('TRUNCATE users CASCADE')
})
afterEach(() => {
  vi.restoreAllMocks()
})

async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return testApp.dataSource.query<T[]>(sql, params)
}

async function insertUser(email = EMAIL): Promise<string> {
  // 协议版本故意留空：两步验证管理不看协议版本
  const rows = await query<{ id: string }>(
    'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
    [email, passwordHash],
  )
  return rows[0].id
}

async function newToken(email = EMAIL): Promise<string> {
  const res = await testApp.http
    .post('/api/auth/login')
    .set('X-Client', 'app')
    .send({ email, password: PASSWORD })
    .expect(200)
  return (res.body as { refreshToken: string }).refreshToken
}

function status(token: string) {
  return testApp.http.get(BASE).set('Cookie', `cx_refresh=${token}`)
}

function post(path: string, token: string, body: object) {
  return testApp.http.post(`${BASE}/${path}`).set('Cookie', `cx_refresh=${token}`).send(body)
}

function base32Decode(text: string): Buffer {
  const bits = [...text].map((c) => BASE32.indexOf(c).toString(2).padStart(5, '0')).join('')
  return Buffer.from(bits.match(/.{8}/g)?.map((byte) => parseInt(byte, 2)) ?? [])
}

function codeFor(secret: string): string {
  return totpAt(base32Decode(secret), stepOf(testApp.clock.now()))
}

// 前后三个时段的码都不会是它
function wrongCode(secret: string): string {
  const step = stepOf(testApp.clock.now())
  const valid = [-1, 0, 1].map((offset) => totpAt(base32Decode(secret), step + offset))
  return ['000000', '111111', '222222', '333333'].find((code) => !valid.includes(code)) as string
}

async function setup(token: string): Promise<string> {
  const res = await post('setup', token, { password: PASSWORD }).expect(200)
  return (res.body as { secret: string }).secret
}

// 开启后时钟走一个时段：开启用掉的那个验证码不能再用
async function enable(token: string) {
  const secret = await setup(token)
  const res = await post('enable', token, { code: codeFor(secret) }).expect(200)
  testApp.clock.advance(STEP_MS)
  return { secret, recoveryCodes: (res.body as { recoveryCodes: string[] }).recoveryCodes }
}

async function enabledUser(email = EMAIL) {
  const userId = await insertUser(email)
  const token = await newToken(email)
  return { userId, token, ...(await enable(token)) }
}

function totpRows(userId: string) {
  return query<{
    secret_ciphertext: string
    pending_expires_at: Date | null
    enabled_at: Date | null
    failed_count: number
  }>('SELECT * FROM user_totp WHERE user_id = $1', [userId])
}

function codeRows(userId: string) {
  return query<{ code_hash: string; used_at: Date | null }>(
    'SELECT code_hash, used_at FROM totp_recovery_codes WHERE user_id = $1 ORDER BY code_hash',
    [userId],
  )
}

async function mfaTimes(userId: string): Promise<(number | null)[]> {
  const rows = await query<{ mfa_at: Date | null }>(
    'SELECT mfa_at FROM auth_sessions WHERE user_id = $1 ORDER BY id',
    [userId],
  )
  return rows.map((row) => row.mfa_at?.getTime() ?? null)
}

async function failedLogins(userId: string): Promise<number> {
  const rows = await query<{ failed_login_count: number }>(
    'SELECT failed_login_count FROM users WHERE id = $1',
    [userId],
  )
  return rows[0].failed_login_count
}

describe('开启两步验证', () => {
  it('开启成功：返回 10 个恢复码，状态为已开启，本会话记为通过、其他会话不记', async () => {
    const userId = await insertUser()
    const token = await newToken()
    await newToken()
    expect((await status(token).expect(200)).body).toEqual({
      enabled: false,
      recoveryCodesLeft: 0,
    })

    const res = await post('setup', token, { password: PASSWORD }).expect(200)
    const { secret, otpauthUri } = res.body as { secret: string; otpauthUri: string }
    expect(secret).toMatch(/^[A-Z2-7]{32}$/)
    expect(otpauthUri).toContain(`otpauth://totp/curryxu.com:alice%40example.com?secret=${secret}&`)
    expect(await service.isEnabled(userId)).toBe(false)

    const code = codeFor(secret)
    const enabled = await post('enable', token, {
      code: ` ${code.slice(0, 3)} ${code.slice(3)}`,
    }).expect(200)

    const { recoveryCodes } = enabled.body as { recoveryCodes: string[] }
    expect(new Set(recoveryCodes).size).toBe(10)
    expect((await status(token).expect(200)).body).toEqual({
      enabled: true,
      recoveryCodesLeft: 10,
    })
    expect(await service.isEnabled(userId)).toBe(true)
    expect(await mfaTimes(userId)).toEqual([testApp.clock.now().getTime(), null])
    expect((await totpRows(userId))[0].pending_expires_at).toBeNull()
  })

  it('密码错误或未确认：分别 400 并记登录失败，只凭密码仍能登录', async () => {
    const userId = await insertUser()
    const token = await newToken()

    expect((await post('setup', token, { password: 'nope12345' }).expect(400)).body).toEqual(
      WRONG_PASSWORD,
    )
    expect(await totpRows(userId)).toEqual([])
    expect(await failedLogins(userId)).toBe(1)

    const secret = await setup(token)
    const res = await post('enable', token, { code: wrongCode(secret) }).expect(400)

    expect(res.body).toEqual(CODE_REJECTED)
    expect(await failedLogins(userId)).toBe(2)
    expect(await service.isEnabled(userId)).toBe(false)
    expect(await codeRows(userId)).toEqual([])
    expect(await mfaTimes(userId)).toEqual([null])
    await newToken()
  })

  it('超过 10 分钟或已开启：过期的密钥不能确认', async () => {
    const userId = await insertUser()
    const token = await newToken()
    const secret = await setup(token)

    testApp.clock.advance(10 * MINUTE_MS)

    expect((await post('enable', token, { code: codeFor(secret) }).expect(400)).body).toEqual(
      SETUP_EXPIRED,
    )
    expect(await service.isEnabled(userId)).toBe(false)
  })

  it('超过 10 分钟或已开启：没取过密钥就提交验证码，按过期处理', async () => {
    await insertUser()
    const token = await newToken()

    expect((await post('enable', token, { code: '123456' }).expect(400)).body).toEqual(
      SETUP_EXPIRED,
    )
  })

  it('超过 10 分钟或已开启：已开启时再取密钥或确认得 409，原设置不变', async () => {
    const { userId, token, secret } = await enabledUser()
    const before = [await totpRows(userId), await codeRows(userId)]

    const again = await post('setup', token, { password: PASSWORD }).expect(409)
    expect(again.body).toEqual(ALREADY_ENABLED)
    const confirm = await post('enable', token, { code: codeFor(secret) }).expect(409)
    expect(confirm.body).toEqual(ALREADY_ENABLED)

    expect([await totpRows(userId), await codeRows(userId)]).toEqual(before)
  })

  it('开启两步验证：第二次取密钥后旧验证码无效，输错次数保留', async () => {
    const userId = await insertUser()
    const token = await newToken()
    const first = await setup(token)
    await query('UPDATE user_totp SET failed_count = 3 WHERE user_id = $1', [userId])
    testApp.clock.advance(9 * MINUTE_MS)

    const second = await setup(token)

    expect(second).not.toBe(first)
    expect((await totpRows(userId))[0]).toMatchObject({ failed_count: 3 })
    expect((await post('enable', token, { code: codeFor(first) }).expect(400)).body).toEqual(
      CODE_REJECTED,
    )
    // 有效期从第二次起算
    testApp.clock.advance(9 * MINUTE_MS)
    await post('enable', token, { code: codeFor(second) }).expect(200)
  })

  it('库里看不到明文：开启后任何表的任何列都不含密钥和恢复码', async () => {
    const { secret, recoveryCodes } = await enabledUser()

    const tables = await query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    )
    let dump = ''
    for (const { table_name } of tables) {
      const rows = await query<{ line: string }>(
        `SELECT row_to_json(t)::text AS line FROM "${table_name}" t`,
      )
      dump += rows.map((row) => row.line).join('\n')
    }
    dump = dump.toLowerCase()

    expect(dump).toContain('secret_ciphertext')
    expect(dump).toContain('code_hash')
    const raw = base32Decode(secret)
    for (const plain of [
      secret,
      raw.toString('hex'),
      raw.toString('base64'),
      raw.toString('base64url'),
      ...recoveryCodes,
      ...recoveryCodes.map((code) => code.replace('-', '')),
    ]) {
      expect(dump).not.toContain(plain.toLowerCase())
    }
  })

  it('开启两步验证：清理只删超过 24 小时的未确认密钥', async () => {
    const enabled = await enabledUser(OTHER)
    const userId = await insertUser()
    await setup(await newToken())

    testApp.clock.advance(23 * HOUR_MS)
    await service.purgePending()
    expect(await totpRows(userId)).toHaveLength(1)

    testApp.clock.advance(2 * HOUR_MS)
    await service.purgePending()

    expect(await totpRows(userId)).toEqual([])
    expect(await totpRows(enabled.userId)).toHaveLength(1)
    expect(await codeRows(enabled.userId)).toHaveLength(10)
  })

  it('清理未确认的密钥：失败只记日志，不抛出', async () => {
    vi.spyOn(TotpRepository.prototype, 'deletePendingExpiredBefore').mockRejectedValue(
      new Error(`boom ${EMAIL}`),
    )
    const output = captureOutput()

    await service.purgePending()

    expect(output.text()).toContain('purge_failed')
    expect(output.text()).not.toContain(EMAIL)
  })
})

const ENDPOINTS = [
  ['get', BASE, undefined],
  ['post', `${BASE}/setup`, { password: PASSWORD }],
  ['post', `${BASE}/enable`, { code: '123456' }],
  ['post', `${BASE}/disable`, { password: PASSWORD, code: '123456' }],
  ['post', `${BASE}/recovery-codes`, { password: PASSWORD, code: '123456' }],
] as const

describe('两步验证管理只给本人的网页会话', () => {
  it.each(ENDPOINTS)('未登录：%s %s 得 401', async (method, path, body) => {
    await insertUser()
    const token = await newToken()
    const login = await testApp.http
      .post('/api/auth/login')
      .set('X-Client', 'app')
      .send({ email: EMAIL, password: PASSWORD })
    const { accessToken } = login.body as { accessToken: string }
    const request = () => testApp.http[method](path)

    const attempts = [
      request(),
      request().set('Cookie', 'cx_refresh=forged'),
      request().set('Cookie', `cx_access=${accessToken}`),
      request().set('Authorization', `Bearer ${accessToken}`),
      request().set('X-Client', 'app').set('Cookie', `cx_refresh=${token}`),
    ]
    for (const attempt of attempts) {
      const res = await (body ? attempt.send(body) : attempt).expect(401)
      expect(res.body).toEqual(UNAUTHORIZED)
    }
  })

  it('未登录：请求体不对也先得 401；过期会话得 401', async () => {
    await insertUser()
    const token = await newToken()

    expect((await testApp.http.post(`${BASE}/setup`).send({}).expect(401)).body).toEqual(
      UNAUTHORIZED,
    )
    testApp.clock.advance(31 * 24 * HOUR_MS)
    await status(token).expect(401)
  })

  it('子站来源：Origin 是博客时关闭得 403，仍为开启', async () => {
    const { userId, token, secret } = await enabledUser()

    await post('disable', token, { password: PASSWORD, code: codeFor(secret) })
      .set('Origin', BLOG)
      .expect(403)

    expect(await service.isEnabled(userId)).toBe(true)
  })

  it('只能操作自己：甲查询和关闭只涉及甲', async () => {
    const alice = await enabledUser()
    const bob = await enabledUser(OTHER)
    const bobBefore = [await totpRows(bob.userId), await codeRows(bob.userId)]
    const bobMfa = await mfaTimes(bob.userId)

    await post('disable', alice.token, {
      password: PASSWORD,
      code: codeFor(alice.secret),
    }).expect(200)

    expect((await status(alice.token).expect(200)).body).toEqual({
      enabled: false,
      recoveryCodesLeft: 0,
    })
    expect((await status(bob.token).expect(200)).body).toEqual({
      enabled: true,
      recoveryCodesLeft: 10,
    })
    expect([await totpRows(bob.userId), await codeRows(bob.userId)]).toEqual(bobBefore)
    expect(await mfaTimes(bob.userId)).toEqual(bobMfa)
  })

  it('只能操作自己：甲不能用乙的恢复码', async () => {
    const alice = await enabledUser()
    const bob = await enabledUser(OTHER)

    await post('disable', alice.token, {
      password: PASSWORD,
      code: bob.recoveryCodes[0],
    }).expect(400)

    expect(await service.isEnabled(alice.userId)).toBe(true)
    expect((await codeRows(bob.userId)).filter((row) => row.used_at)).toEqual([])
  })

  it('两步验证管理只给本人的网页会话：写接口和登录共用按 IP 的限流', async () => {
    await insertUser()
    const token = await newToken()
    const visitor = forwardedFor('203.0.113.7')
    for (let i = 0; i < 10; i++) {
      await post('setup', token, { password: PASSWORD }).set('X-Forwarded-For', visitor).expect(200)
    }

    for (const path of ['setup', 'enable', 'disable', 'recovery-codes']) {
      await post(path, token, { password: PASSWORD, code: '123456' })
        .set('X-Forwarded-For', visitor)
        .expect(429)
    }
    await testApp.http
      .post('/api/auth/login')
      .set('X-Forwarded-For', visitor)
      .send({ email: EMAIL, password: PASSWORD })
      .expect(429)
  })
})

describe('两步验证管理只给本人的网页会话：请求途中会话失效', () => {
  type Write = 'savePending' | 'enable' | 'disable' | 'replaceRecoveryCodes'
  const REVOCATIONS = [
    [
      '会话被删',
      (userId: string) => query('DELETE FROM auth_sessions WHERE user_id = $1', [userId]),
    ],
    ['会话到期', () => testApp.clock.advance(31 * 24 * HOUR_MS)],
  ] as const

  // 在守卫和密码核对都通过之后、写事务开始之前让会话失效
  function revokeBefore(method: Write, revoke: () => unknown) {
    const repository = testApp.app.get(TotpRepository)
    const original = repository[method].bind(repository) as (...args: unknown[]) => Promise<never>
    return vi.spyOn(repository, method).mockImplementation(async (...args: unknown[]) => {
      await revoke()
      return original(...args)
    })
  }

  // 只比设置本身：提交的验证码在写事务之前就已记为用过
  async function snapshot(userId: string) {
    const settings = await query(
      'SELECT secret_ciphertext, pending_expires_at, enabled_at FROM user_totp WHERE user_id = $1',
      [userId],
    )
    return [settings, await codeRows(userId)]
  }

  describe.each(REVOCATIONS)('%s', (_name, revoke) => {
    async function expectRefused(
      method: Write,
      userId: string,
      send: () => ReturnType<typeof post>,
    ) {
      const before = await snapshot(userId)
      const spy = revokeBefore(method, () => revoke(userId))

      const res = await send().expect(401)

      expect(spy).toHaveBeenCalled()
      expect(res.body).toEqual(UNAUTHORIZED)
      expect(await snapshot(userId)).toEqual(before)
    }

    it('取密钥不写入', async () => {
      const userId = await insertUser()
      const token = await newToken()

      await expectRefused('savePending', userId, () => post('setup', token, { password: PASSWORD }))
    })

    it('开启不生效', async () => {
      const userId = await insertUser()
      const token = await newToken()
      const secret = await setup(token)

      await expectRefused('enable', userId, () => post('enable', token, { code: codeFor(secret) }))
      expect(await service.isEnabled(userId)).toBe(false)
    })

    it('关闭不生效', async () => {
      const { userId, token, secret } = await enabledUser()

      await expectRefused('disable', userId, () =>
        post('disable', token, { password: PASSWORD, code: codeFor(secret) }),
      )
    })

    it('换恢复码不生效', async () => {
      const { userId, token, secret } = await enabledUser()

      await expectRefused('replaceRecoveryCodes', userId, () =>
        post('recovery-codes', token, { password: PASSWORD, code: codeFor(secret) }),
      )
    })
  })
})

describe('关闭两步验证', () => {
  it('关闭成功：删密钥和恢复码，清掉所有会话的通过标记', async () => {
    const userId = await insertUser()
    const token = await newToken()
    await newToken()
    const { secret } = await enable(token)
    await query('UPDATE auth_sessions SET mfa_at = now() WHERE user_id = $1', [userId])

    const res = await post('disable', token, {
      password: PASSWORD,
      code: codeFor(secret),
    }).expect(200)

    expect(res.body).toEqual({ success: true })
    expect(await totpRows(userId)).toEqual([])
    expect(await codeRows(userId)).toEqual([])
    expect(await mfaTimes(userId)).toEqual([null, null])
  })

  it('关闭成功：恢复码可以代替验证码，大小写和连字符不影响', async () => {
    const { userId, token, recoveryCodes } = await enabledUser()

    await post('disable', token, {
      password: PASSWORD,
      code: recoveryCodes[3].replace('-', '').toUpperCase(),
    }).expect(200)

    expect(await service.isEnabled(userId)).toBe(false)
  })

  it('凭据不对：缺一项或任一错误都是 400，仍开启', async () => {
    const { userId, token, secret, recoveryCodes } = await enabledUser()

    await post('disable', token, { password: PASSWORD }).expect(400)
    await post('disable', token, { code: codeFor(secret) }).expect(400)
    const badPassword = await post('disable', token, {
      password: 'nope12345',
      code: recoveryCodes[0],
    }).expect(400)
    expect(badPassword.body).toEqual(WRONG_PASSWORD)
    const badCode = await post('disable', token, {
      password: PASSWORD,
      code: wrongCode(secret),
    }).expect(400)
    expect(badCode.body).toEqual(CODE_REJECTED)

    expect(await service.isEnabled(userId)).toBe(true)
    expect(await failedLogins(userId)).toBe(2)
    // 密码错时不能消耗掉恢复码
    expect((await codeRows(userId)).filter((row) => row.used_at)).toEqual([])
  })

  it('关闭两步验证：没开启时得 409，未确认的密钥也算没开启', async () => {
    await insertUser()
    const token = await newToken()
    const body = { password: PASSWORD, code: '123456' }

    expect((await post('disable', token, body).expect(409)).body).toEqual(NOT_ENABLED)
    await setup(token)
    expect((await post('disable', token, body).expect(409)).body).toEqual(NOT_ENABLED)
    expect((await post('recovery-codes', token, body).expect(409)).body).toEqual(NOT_ENABLED)
  })

  it('关闭两步验证：连错 5 次后锁定，三类写接口即使凭据正确也得 429', async () => {
    const { token, secret } = await enabledUser()
    const good = () => ({ password: PASSWORD, code: codeFor(secret) })
    for (let i = 0; i < 5; i++) {
      await post('disable', token, { password: PASSWORD, code: wrongCode(secret) }).expect(400)
    }

    for (const path of ['setup', 'enable', 'disable', 'recovery-codes']) {
      const res = await post(path, token, good()).expect(429)
      expect(res.body).toEqual({
        statusCode: 429,
        message: '登录失败次数过多，账号已临时锁定，请 15 分钟后再试',
        retryAfterSeconds: 900,
      })
    }

    testApp.clock.advance(15 * MINUTE_MS)
    await post('disable', token, good()).expect(200)
  })

  it('关闭两步验证：并发的错误密码不能绕过锁定', async () => {
    const { token } = await enabledUser()

    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        post('disable', token, { password: 'nope12345', code: '123456' }),
      ),
    )

    expect(results.map((res) => res.status).sort()).toEqual([
      400, 400, 400, 400, 400, 429, 429, 429,
    ])
  })
})

describe('恢复码', () => {
  it('换一组：得到 10 个新码，旧码全部作废', async () => {
    const { userId, token, secret, recoveryCodes } = await enabledUser()
    await query('UPDATE totp_recovery_codes SET used_at = now() WHERE user_id = $1', [userId])
    expect((await status(token).expect(200)).body).toEqual({
      enabled: true,
      recoveryCodesLeft: 0,
    })

    const res = await post('recovery-codes', token, {
      password: PASSWORD,
      code: codeFor(secret),
    }).expect(200)

    const next = (res.body as { recoveryCodes: string[] }).recoveryCodes
    expect(new Set(next).size).toBe(10)
    expect(next.filter((code) => recoveryCodes.includes(code))).toEqual([])
    expect(await codeRows(userId)).toHaveLength(10)
    expect((await status(token).expect(200)).body).toEqual({
      enabled: true,
      recoveryCodesLeft: 10,
    })
    expect(await service.verifySecondFactor(userId, recoveryCodes[0])).toBe('wrong')
    expect(await service.verifySecondFactor(userId, next[0])).toBe('ok')
  })

  it('换一组：密码错误得 400，原有恢复码不变', async () => {
    const { userId, token, secret } = await enabledUser()
    const before = await codeRows(userId)

    const res = await post('recovery-codes', token, {
      password: 'nope12345',
      code: codeFor(secret),
    }).expect(400)

    expect(res.body).toEqual(WRONG_PASSWORD)
    expect(await codeRows(userId)).toEqual(before)
  })

  it('恢复码不能用来换码：400 并记一次失败，原有恢复码仍有效', async () => {
    const { userId, token, recoveryCodes } = await enabledUser()
    const before = await codeRows(userId)

    const res = await post('recovery-codes', token, {
      password: PASSWORD,
      code: recoveryCodes[0],
    }).expect(400)

    expect(res.body).toEqual(CODE_REJECTED)
    expect(await failedLogins(userId)).toBe(1)
    expect(await codeRows(userId)).toEqual(before)
  })

  it('恢复码登录一次：同一个码并发核对只成功一次', async () => {
    const { userId, token, recoveryCodes } = await enabledUser()

    const results = await Promise.all(
      Array.from({ length: 5 }, () => service.verifySecondFactor(userId, recoveryCodes[0])),
    )

    expect(results.filter((result) => result === 'ok')).toHaveLength(1)
    expect((await status(token).expect(200)).body).toEqual({
      enabled: true,
      recoveryCodesLeft: 9,
    })
  })

  it('恢复码登录一次：没开启的账号什么码都不通过', async () => {
    const userId = await insertUser()
    await setup(await newToken())

    expect(await service.verifySecondFactor(userId, '123456')).toBe('wrong')
  })
})

describe('验证码试错次数限制', () => {
  it('验证码试错次数限制：retryAfterSeconds 是当前窗口剩下的秒数', async () => {
    const userId = await insertUser()
    await setup(await newToken())
    expect(await service.retryAfterSeconds(userId)).toBe(0)

    await query('UPDATE user_totp SET failed_window_started_at = $2 WHERE user_id = $1', [
      userId,
      testApp.clock.now(),
    ])
    testApp.clock.advance(HOUR_MS)

    expect(await service.retryAfterSeconds(userId)).toBe(23 * 3600)
    testApp.clock.advance(24 * HOUR_MS)
    expect(await service.retryAfterSeconds(userId)).toBe(0)
  })
})

describe('两步验证操作记入日志', () => {
  it('开启与关闭：各一行事件带账号编号，不含敏感内容', async () => {
    const userId = await insertUser()
    const token = await newToken()
    const output = captureOutput()

    const secret = await setup(token)
    const { recoveryCodes } = (await post('enable', token, { code: codeFor(secret) }).expect(200))
      .body as { recoveryCodes: string[] }
    testApp.clock.advance(STEP_MS)
    const wrong = wrongCode(secret)
    await post('disable', token, { password: PASSWORD, code: wrong }).expect(400)
    const code = codeFor(secret)
    const next = (await post('recovery-codes', token, { password: PASSWORD, code }).expect(200))
      .body as { recoveryCodes: string[] }
    await post('disable', token, { password: PASSWORD, code: next.recoveryCodes[0] }).expect(200)

    const events = output
      .lines()
      .map((line) => JSON.parse(line) as { message: { event?: string; userId?: string } })
      .map(({ message }) => message)
      .filter((message) => message.event?.startsWith('totp_'))
    expect(events).toEqual(
      [
        'totp_enabled',
        'totp_code_rejected',
        'totp_recovery_codes_regenerated',
        'totp_recovery_code_used',
        'totp_disabled',
      ].map((event) => ({ event, userId })),
    )
    for (const sensitive of [
      EMAIL,
      PASSWORD,
      secret,
      code,
      wrong,
      ...recoveryCodes,
      ...next.recoveryCodes,
    ]) {
      expect(output.text()).not.toContain(sensitive)
    }
  })
})
