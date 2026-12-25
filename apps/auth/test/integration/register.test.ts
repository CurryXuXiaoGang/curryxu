import { createHash } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { VerificationCodeRepository } from '../../src/codes/verification-code.repository'
import { User } from '../../src/entities/user.entity'
import { SessionService } from '../../src/sessions/session.service'
import { hold, releaseHolds } from './gate'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const PASSWORD = 'abc12345'
const TERMS = '2026-12-23'
const CODE_INVALID = { statusCode: 400, message: '验证码错误或已过期' }
const INVALID_REQUEST = { statusCode: 400, message: '请求格式不正确' }
const DAY_MS = 24 * 3600_000

interface UserRow {
  id: string
  email: string
  password_hash: string
  nickname: string
  terms_version: string
  terms_agreed_at: Date
}

async function reset(testApp: TestApp): Promise<void> {
  await testApp.dataSource.query(
    'TRUNCATE users, auth_verification_codes, auth_email_quota CASCADE',
  )
  testApp.email.reset()
}

async function sendCode(testApp: TestApp, email = EMAIL): Promise<string> {
  await testApp.http
    .post('/api/auth/email/send-code')
    .send({ email, purpose: 'register' })
    .expect(200)
  return testApp.email.lastCode()
}

function body(code: string, overrides: Record<string, unknown> = {}) {
  return {
    email: EMAIL,
    code,
    password: PASSWORD,
    nickname: '小艾',
    termsVersion: TERMS,
    ...overrides,
  }
}

function register(testApp: TestApp, payload: object) {
  return testApp.http.post('/api/auth/register').send(payload)
}

function registerApp(testApp: TestApp, payload: object) {
  return register(testApp, payload).set('X-Client', 'app')
}

function users(testApp: TestApp): Promise<UserRow[]> {
  return testApp.dataSource.query<UserRow[]>('SELECT * FROM users ORDER BY id')
}

function sessions(testApp: TestApp) {
  return testApp.dataSource.query<{ user_id: string; token_hash: string; expires_at: Date }[]>(
    'SELECT user_id, token_hash, expires_at FROM auth_sessions ORDER BY id',
  )
}

function claims(token: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as Record<
    string,
    unknown
  >
}

function wrong(code: string): string {
  return code === '000000' ? '000001' : '000000'
}

let testApp: TestApp

beforeAll(async () => {
  testApp = await startTestApp()
})
afterAll(async () => {
  await testApp?.close()
})
beforeEach(async () => {
  await reset(testApp)
})
afterEach(releaseHolds)

describe('邮箱验证码注册', () => {
  it('App 注册成功', async () => {
    const code = await sendCode(testApp)

    const res = await registerApp(testApp, body(code, { nickname: ' 小艾 ' })).expect(201)

    expect(Object.keys(res.body).sort()).toEqual(['accessToken', 'refreshToken'])
    expect(res.headers['set-cookie']).toBeUndefined()
    const [user] = await users(testApp)
    expect(user).toMatchObject({ email: EMAIL, nickname: '小艾', terms_version: TERMS })
    expect(user.terms_agreed_at).toEqual(testApp.clock.now())
    expect(user.password_hash).toMatch(/^scrypt\$16384\$8\$1\$/)
    expect(claims(res.body.accessToken as string)).toMatchObject({
      sub: user.id,
      nickname: '小艾',
    })
  })

  it('App 注册成功：会话只存刷新令牌的 SHA-256，30 天有效', async () => {
    const code = await sendCode(testApp)

    const res = await registerApp(testApp, body(code)).expect(201)

    const token = res.body.refreshToken as string
    expect(Buffer.from(token, 'base64url')).toHaveLength(32)
    const rows = await sessions(testApp)
    expect(rows).toEqual([
      {
        user_id: (await users(testApp))[0].id,
        token_hash: createHash('sha256').update(token).digest('hex'),
        expires_at: new Date(testApp.clock.now().getTime() + 30 * DAY_MS),
      },
    ])
  })

  it('同一验证码并发提交', async () => {
    const code = await sendCode(testApp)

    // 两个请求都读到未消耗的验证码并比对通过之后才放行消耗
    const consume = hold(testApp.app.get(VerificationCodeRepository), 'consume', 2)

    const pending = Promise.all([
      registerApp(testApp, body(code)),
      registerApp(testApp, body(code)),
    ])
    await consume.reached
    consume.release()
    const responses = await pending

    expect(responses.map((res) => res.status).sort()).toEqual([201, 400])
    expect(await users(testApp)).toHaveLength(1)
    expect(await sessions(testApp)).toHaveLength(1)
  })

  it('邮箱验证码注册：发码之后邮箱已被占用返回 409', async () => {
    const code = await sendCode(testApp)
    await testApp.dataSource.query('INSERT INTO users (email, password_hash) VALUES ($1, $2)', [
      EMAIL,
      'unused',
    ])

    const res = await register(testApp, body(code)).expect(409)

    expect(res.body).toEqual({ statusCode: 409, message: '该邮箱已注册' })
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await sessions(testApp)).toHaveLength(0)
  })

  describe('线上配置', () => {
    let online: TestApp

    beforeAll(async () => {
      online = await startTestApp({
        config: { siteOrigin: 'https://curryxu.com', cookieDomain: 'curryxu.com' },
      })
    })
    afterAll(async () => {
      await online?.close()
    })
    beforeEach(async () => {
      await reset(online)
    })

    it('网页注册成功（网页会话 Cookie 的属性：线上配置下登录）', async () => {
      const code = await sendCode(online)

      const res = await register(online, body(code))
        .set('Origin', 'https://curryxu.com')
        .expect(201)

      expect(res.body).toEqual({ status: 'active' })
      const cookies = res.get('Set-Cookie') ?? []
      expect(cookies).toHaveLength(2)
      const access = cookies.find((cookie) => cookie.startsWith('cx_access=')) ?? ''
      const refresh = cookies.find((cookie) => cookie.startsWith('cx_refresh=')) ?? ''
      expect(access).toMatch(/^cx_access=[\w-]+\.[\w-]+\.[\w-]+;/)
      for (const part of [
        'Domain=curryxu.com',
        'Path=/;',
        'HttpOnly',
        'Secure',
        'SameSite=Lax',
        'Max-Age=900;',
      ]) {
        expect(access).toContain(part)
      }
      expect(refresh).toMatch(/^cx_refresh=[\w-]{43};/)
      for (const part of [
        'Path=/api/auth;',
        'HttpOnly',
        'Secure',
        'SameSite=Strict',
        'Max-Age=34560000;',
      ]) {
        expect(refresh).toContain(part)
      }
      expect(refresh).not.toContain('Domain')
      const token = refresh.slice('cx_refresh='.length, refresh.indexOf(';'))
      expect((await sessions(online))[0].token_hash).toBe(
        createHash('sha256').update(token).digest('hex'),
      )
    })
  })
})

describe('网页会话 Cookie 的属性', () => {
  it('本机配置下登录', async () => {
    const code = await sendCode(testApp)

    const res = await register(testApp, body(code))
      .set('Origin', 'http://localhost:5174')
      .expect(201)

    const cookies = res.get('Set-Cookie') ?? []
    expect(cookies).toHaveLength(2)
    for (const cookie of cookies) {
      expect(cookie).toContain('HttpOnly')
      expect(cookie).not.toContain('Domain')
      expect(cookie).not.toContain('Secure')
    }
  })
})

describe('两种客户端的令牌传递', () => {
  it('App 请求忽略 Cookie：注册时带着 Cookie 也不发 Cookie', async () => {
    const code = await sendCode(testApp)

    const res = await registerApp(testApp, body(code))
      .set('Cookie', 'cx_refresh=anything')
      .expect(201)

    expect(res.headers['set-cookie']).toBeUndefined()
    expect(res.body.refreshToken).toEqual(expect.any(String))
  })

  it('两种客户端的令牌传递：X-Client 不是 app 时按网页处理', async () => {
    const code = await sendCode(testApp)

    const res = await register(testApp, body(code)).set('X-Client', 'App').expect(201)

    expect(res.body).toEqual({ status: 'active' })
    expect(res.get('Set-Cookie')).toHaveLength(2)
  })
})

describe('注册输入校验', () => {
  async function rejects(overrides: Record<string, unknown>, message: string) {
    const code = await sendCode(testApp)

    const res = await register(testApp, body(code, overrides)).expect(400)

    expect(res.body).toEqual({ statusCode: 400, message })
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await users(testApp)).toHaveLength(0)
    // 验证码没有被消耗
    await registerApp(testApp, body(code)).expect(201)
  }

  it('密码过短不消耗验证码', async () => {
    await rejects({ password: 'abc1234' }, '密码至少需要 8 位')
  })

  it.each([
    ['缺失', undefined],
    ['过期', '2026-01-01'],
  ])('协议版本缺失或过期：%s', async (_name, termsVersion) => {
    await rejects({ termsVersion }, '请先阅读并同意最新版用户协议')
  })

  it.each([
    ['缺失', undefined],
    ['为空', ''],
    ['21 个字符', 'x'.repeat(21)],
    ['含换行', '小\n艾'],
  ])('注册输入校验：昵称%s', async (_name, nickname) => {
    await rejects({ nickname }, '名字需要 1 到 20 个字符，不能包含换行')
  })

  it('注册输入校验：邮箱格式', async () => {
    await rejects({ email: 'not-an-email' }, '邮箱格式不正确')
  })

  it.each([
    ['email 是数组', { email: ['a@b.co'] }],
    ['password 是数字', { password: 12345678 }],
    ['code 是数字', { code: 123456 }],
    ['nickname 是数字', { nickname: 5 }],
    ['termsVersion 是数组', { termsVersion: [TERMS] }],
    ['password 超长', { password: 'a1'.repeat(129) }],
  ])('注册输入校验：%s 返回 400 而不是 500', async (_name, overrides) => {
    const res = await register(testApp, body('123456', overrides)).expect(400)

    expect(res.body).toEqual(INVALID_REQUEST)
  })

  it.each(['null', '[]', '"text"'])('注册输入校验：请求体是 %s 返回 400', async (raw) => {
    const res = await testApp.http
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send(raw)
      .expect(400)

    expect(res.body).toMatchObject({ statusCode: 400 })
  })
})

describe('验证码的有效期与发送次数限制', () => {
  it('过期与次数用尽：发出超过 10 分钟', async () => {
    const code = await sendCode(testApp)
    testApp.clock.advance(11 * 60_000)

    const res = await register(testApp, body(code)).expect(400)

    expect(res.body).toEqual(CODE_INVALID)
    expect(await users(testApp)).toHaveLength(0)
  })

  it('过期与次数用尽：已经输错 5 次', async () => {
    const code = await sendCode(testApp)
    for (let i = 0; i < 5; i++) {
      const res = await register(testApp, body(wrong(code))).expect(400)
      expect(res.body).toEqual(CODE_INVALID)
    }

    const res = await register(testApp, body(code)).expect(400)

    expect(res.body).toEqual(CODE_INVALID)
    expect(await users(testApp)).toHaveLength(0)
  })
})

describe('邮件发送失败可立即重试', () => {
  it('旧验证码仍可用', async () => {
    const previous = await sendCode(testApp)
    testApp.clock.advance(70_000)
    testApp.email.failNext = true
    await testApp.http
      .post('/api/auth/email/send-code')
      .send({ email: EMAIL, purpose: 'register' })
      .expect(503)

    await registerApp(testApp, body(previous)).expect(201)
  })
})

describe('账号表接收迁入的账号', () => {
  let migrated: TestApp

  // 独立的库：编号序列没有被别的用例推进过
  beforeAll(async () => {
    migrated = await startTestApp()
  })
  afterAll(async () => {
    await migrated?.close()
  })

  it('迁移后新账号编号与重复执行', async () => {
    await migrated.dataSource.query(
      `INSERT INTO users (id, email, password_hash) VALUES (7, 'old@example.com', 'scrypt$x')`,
    )
    expect(await migrated.dataSource.runMigrations()).toEqual([])
    const code = await sendCode(migrated)

    await registerApp(migrated, body(code)).expect(201)

    expect((await users(migrated)).map((user) => user.id)).toEqual(['7', '10001'])
  })
})

describe('用验证码重置密码', () => {
  async function registeredUser(): Promise<User> {
    await registerApp(testApp, body(await sendCode(testApp))).expect(201)
    await testApp.dataSource.query('DELETE FROM auth_sessions')
    return testApp.dataSource.getRepository(User).findOneByOrFail({ email: EMAIL })
  }

  it.each([
    ['密码已改', `UPDATE users SET password_hash = 'changed'`],
    ['账号已封禁', 'UPDATE users SET status = 3'],
  ])('重置后旧会话失效：读到账号之后%s，不再建会话', async (_name, change) => {
    const user = await registeredUser()
    await testApp.dataSource.query(change)

    await expect(testApp.app.get(SessionService).create(user)).resolves.toBeNull()

    expect(await sessions(testApp)).toHaveLength(0)
  })

  it('重置后旧会话失效：改密事务未提交时，建会话等它结束', async () => {
    const user = await registeredUser()
    const change = testApp.dataSource.createQueryRunner()
    try {
      await change.startTransaction()
      await change.query(`UPDATE users SET password_hash = 'changed'`)
      const created = testApp.app.get(SessionService).create(user)
      await vi.waitFor(async () => {
        const waiting = await testApp.dataSource.query<unknown[]>(
          `SELECT 1 FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        )
        expect(waiting).toHaveLength(1)
      })
      await change.commitTransaction()

      await expect(created).resolves.toBeNull()
    } finally {
      if (change.isTransactionActive) await change.rollbackTransaction()
      await change.release()
    }
    expect(await sessions(testApp)).toHaveLength(0)
  })
})
