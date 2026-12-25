import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { VerificationCodeService } from '../../src/codes/verification-code.service'
import { VerificationCodeRepository } from '../../src/codes/verification-code.repository'
import { EmailQuotaRepository } from '../../src/codes/email-quota.repository'
import { arrivalsOf, hold, releaseHolds, waitForLockWaiters } from './gate'
import { captureOutput } from '../capture-output'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const MAIL_FAILED = { statusCode: 503, message: '邮件发送失败，请稍后重试' }

function sendCode(testApp: TestApp, email: unknown = EMAIL, purpose: unknown = 'register') {
  return testApp.http.post('/api/auth/email/send-code').send({ email, purpose })
}

async function reset(testApp: TestApp): Promise<void> {
  await testApp.dataSource.query(
    'TRUNCATE users, auth_verification_codes, auth_email_quota CASCADE',
  )
  testApp.email.reset()
}

async function addUser(testApp: TestApp, email: string, status = 1): Promise<void> {
  await testApp.dataSource.query(
    'INSERT INTO users (email, password_hash, status) VALUES ($1, $2, $3)',
    [email, 'unused', status],
  )
}

async function quotaRows(testApp: TestApp): Promise<number> {
  const rows = await testApp.dataSource.query<unknown[]>('SELECT id FROM auth_email_quota')
  return rows.length
}

async function fillQuota(testApp: TestApp, count: number): Promise<void> {
  await testApp.dataSource.query(
    'INSERT INTO auth_email_quota (created_at) SELECT $1 FROM generate_series(1, $2)',
    [testApp.clock.now(), count],
  )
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
afterEach(() => vi.restoreAllMocks())

afterEach(releaseHolds)

describe('发送邮箱验证码', () => {
  it('注册验证码发到规范化后的邮箱', async () => {
    const res = await sendCode(testApp, ' Alice@Example.com ').expect(200)

    expect(res.body).toEqual({ resendAfterSeconds: 60 })
    expect(testApp.email.sent).toHaveLength(1)
    expect(testApp.email.sent[0]).toMatchObject({
      to: EMAIL,
      subject: '【curryxu.com】验证码',
    })
    const code = testApp.email.lastCode()
    const rows = await testApp.dataSource.query<{ code_hash: string }[]>(
      'SELECT code_hash FROM auth_verification_codes',
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].code_hash).not.toBe(code)
    expect(res.text).not.toContain(code)
  })

  it('发送邮箱验证码：邮件语言随 Accept-Language', async () => {
    await sendCode(testApp).set('Accept-Language', 'en').expect(200)
    expect(testApp.email.sent[0].subject).toBe('[curryxu.com] Verification code')
  })

  it('已注册邮箱申请注册验证码', async () => {
    await addUser(testApp, EMAIL)

    const res = await sendCode(testApp).expect(409)

    expect(res.body).toEqual({ statusCode: 409, message: '该邮箱已注册' })
    expect(testApp.email.sent).toHaveLength(0)
  })

  it('重置用途不泄露邮箱是否注册', async () => {
    await addUser(testApp, EMAIL)

    const registered = await sendCode(testApp, EMAIL, 'reset_password').expect(200)
    const unknown = await sendCode(testApp, 'nobody@example.com', 'reset_password').expect(200)

    expect(unknown.body).toEqual(registered.body)
    expect(testApp.email.sent.map((mail) => mail.to)).toEqual([EMAIL])
    // 不发信也占额度，否则能从剩余额度猜出邮箱是否注册
    expect(await quotaRows(testApp)).toBe(2)
  })

  it('重置用途不泄露邮箱是否注册：已封禁账号不发信', async () => {
    await addUser(testApp, EMAIL, 3)
    await sendCode(testApp, EMAIL, 'reset_password').expect(200)
    expect(testApp.email.sent).toHaveLength(0)
  })

  it.each([
    ['not-an-email', 'register', '邮箱格式不正确'],
    [['a@example.com'], 'register', '请求格式不正确'],
    [EMAIL, 'login', '请求格式不正确'],
  ])('发送邮箱验证码：拒绝邮箱 %j、用途 %s', async (email, purpose, message) => {
    const res = await sendCode(testApp, email, purpose).expect(400)

    expect(res.body).toEqual({ statusCode: 400, message })
    expect(await quotaRows(testApp)).toBe(0)
  })
})

describe('验证码的有效期与发送次数限制', () => {
  it('60 秒内重复发送', async () => {
    await sendCode(testApp).expect(200)
    testApp.clock.advance(40_000)

    const res = await sendCode(testApp).expect(429)

    expect(res.body).toEqual({
      statusCode: 429,
      message: '发送太频繁，请 20 秒后再试',
      retryAfterSeconds: 20,
    })
    expect(await quotaRows(testApp)).toBe(1)
  })

  it('一小时内第 6 次', async () => {
    for (let i = 0; i < 5; i++) {
      await sendCode(testApp).expect(200)
      testApp.clock.advance(61_000)
    }

    const res = await sendCode(testApp).expect(429)

    expect(res.body).toEqual({
      statusCode: 429,
      message: '该邮箱发送验证码次数过多，请稍后再试',
      retryAfterSeconds: 3600 - 5 * 61,
    })
    expect(testApp.email.sent).toHaveLength(5)
    expect(await quotaRows(testApp)).toBe(5)
  })

  it('60 秒内重复发送：两个并发请求只发一封', async () => {
    // 第一个请求停在落库之前，等第二个也进了发码流程：不排队的话它查不到记录，会再发一封
    const write = hold(testApp.app.get(VerificationCodeRepository), 'replace')
    const entered = arrivalsOf(testApp.app.get(VerificationCodeService), 'issue', 2)

    const pending = Promise.all([sendCode(testApp), sendCode(testApp)])
    await write.reached
    await entered
    write.release()
    const responses = await pending

    expect(responses.map((res) => res.status).sort()).toEqual([200, 429])
    expect(testApp.email.sent).toHaveLength(1)
    expect(await quotaRows(testApp)).toBe(1)
  })
})

describe('邮件发送失败可立即重试', () => {
  it('失败后立即重试成功', async () => {
    testApp.email.failNext = true

    const failed = await sendCode(testApp).expect(503)
    expect(failed.body).toEqual(MAIL_FAILED)
    expect(await quotaRows(testApp)).toBe(0)

    await sendCode(testApp).expect(200)
    expect(testApp.email.sent).toHaveLength(1)
  })

  // 经 HTTP 注册的部分由注册接口的测试补证
  it('旧验证码仍可用', async () => {
    await sendCode(testApp).expect(200)
    const previous = testApp.email.lastCode()
    testApp.clock.advance(70_000)
    testApp.email.failNext = true

    await sendCode(testApp).expect(503)

    await expect(
      testApp.app.get(VerificationCodeService).verify(EMAIL, 'register', previous),
    ).resolves.toBeUndefined()
  })
})

describe('全站发信总量上限', () => {
  it('超出上限', async () => {
    await fillQuota(testApp, 199)
    await sendCode(testApp, 'a@example.com').expect(200)

    const res = await sendCode(testApp, 'b@example.com').expect(503)

    expect(res.body).toEqual(MAIL_FAILED)
    expect(testApp.email.sent).toHaveLength(1)
    expect(await quotaRows(testApp)).toBe(200)
  })

  it('已注册与未注册邮箱结果相同', async () => {
    await addUser(testApp, EMAIL)
    await fillQuota(testApp, 200)

    for (const email of [EMAIL, 'nobody@example.com']) {
      for (const purpose of ['register', 'reset_password']) {
        const res = await sendCode(testApp, email, purpose).expect(503)
        expect(res.body).toEqual(MAIL_FAILED)
      }
    }
    expect(testApp.email.sent).toHaveLength(0)
  })

  describe('上限配置为 2', () => {
    let limited: TestApp

    beforeAll(async () => {
      limited = await startTestApp({ config: { emailDailyLimit: 2 } })
    })
    afterAll(async () => {
      await limited?.close()
    })
    beforeEach(async () => {
      await reset(limited)
    })

    it('上限可配置且随时间恢复', async () => {
      await sendCode(limited, 'a@example.com').expect(200)
      limited.clock.advance(1_000)
      await sendCode(limited, 'b@example.com').expect(200)
      await sendCode(limited, 'c@example.com').expect(503)

      limited.clock.advance(24 * 3600_000 - 1_000)

      await sendCode(limited, 'c@example.com').expect(200)
    })

    it('超出上限：并发请求也不会超', async () => {
      // 挡住额度表的写入直到 5 个请求都停在库里：数行数和插入若不互斥，它们都会数到 0
      const blocker = limited.dataSource.createQueryRunner()
      await blocker.startTransaction()
      let pending
      try {
        await blocker.query('LOCK TABLE auth_email_quota IN EXCLUSIVE MODE')
        pending = Promise.all([1, 2, 3, 4, 5].map((i) => sendCode(limited, `u${i}@example.com`)))
        await waitForLockWaiters(limited.dataSource, 5)
      } finally {
        await blocker.commitTransaction()
        await blocker.release()
      }
      const responses = await pending

      expect(responses.map((res) => res.status).sort()).toEqual([200, 200, 503, 503, 503])
      expect(limited.email.sent).toHaveLength(2)
      expect(await quotaRows(limited)).toBe(2)
    })
  })

  describe('已达上限后服务重启', () => {
    let restarted: TestApp

    beforeAll(async () => {
      const first = await startTestApp({ config: { emailDailyLimit: 1 } })
      await sendCode(first).expect(200)
      await first.close()
      restarted = await startTestApp({
        config: { emailDailyLimit: 1 },
        database: first.database,
      })
    })
    afterAll(async () => {
      await restarted?.close()
    })

    it('重启后不清零', async () => {
      const res = await sendCode(restarted, 'b@example.com').expect(503)
      expect(res.body).toEqual(MAIL_FAILED)
      expect(restarted.email.sent).toHaveLength(0)
    })
  })
})

describe('日志不含敏感信息', () => {
  it('发信失败', async () => {
    class MessageRejected extends Error {}
    let providerMessage = ''
    vi.spyOn(testApp.email, 'send').mockImplementationOnce(({ to, text }) => {
      providerMessage = `rejected ${to}: ${text}`
      return Promise.reject(new MessageRejected(providerMessage))
    })
    const output = captureOutput()

    await sendCode(testApp).expect(503)

    await vi.waitFor(() => expect(output.text()).toContain('email_send_failed'))
    expect(output.text()).toContain('MessageRejected')
    expect(output.text()).not.toContain(EMAIL)
    const code = providerMessage.match(/\d{6}/)?.[0]
    expect(code).toBeDefined()
    expect(output.text()).not.toContain(code)
  })
})

describe('全站发信总量上限：退回额度失败', () => {
  it.each([
    [
      '发信失败仍是 503',
      503,
      () => vi.spyOn(testApp.email, 'send').mockRejectedValueOnce(new Error('rejected')),
    ],
    ['邮箱已注册仍是 409', 409, () => addUser(testApp, EMAIL)],
    [
      '发送太频繁仍是 429',
      429,
      async () => {
        await sendCode(testApp).expect(200)
      },
    ],
  ])('%s', async (_, status, arrange) => {
    await arrange()
    vi.spyOn(testApp.app.get(EmailQuotaRepository), 'release').mockRejectedValueOnce(
      new Error(`delete failed for ${EMAIL}`),
    )
    const output = captureOutput()

    await sendCode(testApp).expect(status)

    expect(output.text()).toContain('quota_release_failed')
    expect(output.text()).not.toContain(EMAIL)
  })
})
