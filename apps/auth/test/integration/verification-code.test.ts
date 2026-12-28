import type { HttpException } from '@nestjs/common'
import { SchedulerRegistry } from '@nestjs/schedule'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { EmailQuotaRepository } from '../../src/codes/email-quota.repository'
import { VerificationCodeService } from '../../src/codes/verification-code.service'
import { runWithLanguage } from '../../src/i18n/language-context'
import { MESSAGES } from '../../src/i18n/messages'
import { SessionService } from '../../src/sessions/session.service'
import { VerificationCodeRepository } from '../../src/codes/verification-code.repository'
import { captureOutput } from '../capture-output'
import { hold, releaseHolds } from './gate'
import { startTestApp, type TestApp } from './harness'

const EMAIL = 'alice@example.com'
const INVALID = MESSAGES['auth.codeInvalid'].zh

let testApp: TestApp
let service: VerificationCodeService
let start: number

beforeAll(async () => {
  testApp = await startTestApp()
  service = testApp.app.get(VerificationCodeService)
})
afterAll(async () => {
  await testApp?.close()
})
beforeEach(async () => {
  await testApp.dataSource.query(
    'TRUNCATE auth_verification_codes, auth_email_quota RESTART IDENTITY',
  )
  testApp.email.reset()
  start = testApp.clock.now().getTime()
})

const at = (seconds: number) =>
  testApp.clock.advance(start + seconds * 1000 - testApp.clock.now().getTime())

interface Row {
  email: string
  code_hash: string
  attempts: number
}
const rows = () =>
  testApp.dataSource.query<Row[]>('SELECT * FROM auth_verification_codes ORDER BY id')

const statusAndBody = async (promise: Promise<unknown>) => {
  const error = (await promise.then(
    () => expect.fail('应当抛错'),
    (e: unknown) => e,
  )) as HttpException
  return {
    status: error.getStatus(),
    message: error.message,
    ...(error.getResponse() as { retryAfterSeconds?: number }),
  }
}

const wrongFor = (code: string) => (code === '000000' ? '111111' : '000000')

afterEach(releaseHolds)

describe('issue', () => {
  it('emails a 6-digit code, stores only its hash, and returns no code', async () => {
    const result = await service.issue(EMAIL, 'register')

    expect(testApp.email.sent).toHaveLength(1)
    expect(testApp.email.sent[0].to).toBe(EMAIL)
    const code = testApp.email.lastCode()
    expect(code).toMatch(/^\d{6}$/)
    expect(JSON.stringify(result)).not.toContain(code)

    const [row] = await rows()
    expect(row.code_hash).not.toContain(code)
    expect(row.code_hash).toHaveLength(64)
  })

  it('keeps only the newest code usable per email and purpose', async () => {
    await service.issue(EMAIL, 'register')
    const first = testApp.email.lastCode()
    at(61)
    await service.issue(EMAIL, 'register')
    const second = testApp.email.lastCode()

    await expect(
      service.verify(EMAIL, 'register', first === second ? '000000' : first),
    ).rejects.toThrow(INVALID)
    await expect(service.verify(EMAIL, 'register', second)).resolves.toBeUndefined()
  })

  it('rejects a request 20 seconds after the previous one with 429 and ~40 seconds remaining', async () => {
    await service.issue(EMAIL, 'register')
    at(20)

    const error = await statusAndBody(service.issue(EMAIL, 'register'))
    expect(error.status).toBe(429)
    expect(error.retryAfterSeconds).toBe(40)
    expect(error.message).toContain('40')
    expect(testApp.email.sent).toHaveLength(1)
  })

  it('allows a new request once the 60 second cooldown has passed', async () => {
    await service.issue(EMAIL, 'register')
    at(60)
    await expect(service.issue(EMAIL, 'register')).resolves.toEqual({ resendAfterSeconds: 60 })
  })

  it('rejects the 6th request within an hour with 429 and does not send', async () => {
    for (let i = 0; i < 5; i++) {
      at(i * 61)
      await service.issue(EMAIL, 'register')
    }
    at(5 * 61)

    expect((await statusAndBody(service.issue(EMAIL, 'register'))).status).toBe(429)
    expect(testApp.email.sent).toHaveLength(5)

    at(3600 + 1)
    await expect(service.issue(EMAIL, 'register')).resolves.toBeDefined()
  })

  it('with deliver=false sends nothing but still enforces the cooldown and stores a row', async () => {
    await service.issue(EMAIL, 'reset_password', { deliver: false })
    expect(testApp.email.sent).toHaveLength(0)
    expect(await rows()).toHaveLength(1)

    at(20)
    const error = await statusAndBody(service.issue(EMAIL, 'reset_password', { deliver: false }))
    expect(error.status).toBe(429)
  })

  it('counts cooldown and hourly limit per purpose and per email', async () => {
    await service.issue(EMAIL, 'register')
    await expect(service.issue(EMAIL, 'reset_password')).resolves.toBeDefined()
    await expect(service.issue('bob@example.com', 'register')).resolves.toBeDefined()
  })

  it('on delivery failure reports an error, stores nothing, and applies no cooldown', async () => {
    await service.issue(EMAIL, 'register')
    at(61)

    testApp.email.failNext = true
    const error = await statusAndBody(service.issue(EMAIL, 'register'))
    expect(error.status).toBe(503)
    expect(error.message).toContain('邮件发送失败')
    expect(await rows()).toHaveLength(1)

    await expect(service.issue(EMAIL, 'register')).resolves.toBeDefined()
  })

  it('does not invalidate the previous code when delivery of the new one fails', async () => {
    await service.issue(EMAIL, 'register')
    const previous = testApp.email.lastCode()
    at(61)
    testApp.email.failNext = true
    await service.issue(EMAIL, 'register').catch(() => undefined)

    await expect(service.verify(EMAIL, 'register', previous)).resolves.toBeUndefined()
  })
})

describe('verify', () => {
  it('accepts the correct code within 10 minutes', async () => {
    await service.issue(EMAIL, 'register')
    at(599)
    await expect(
      service.verify(EMAIL, 'register', testApp.email.lastCode()),
    ).resolves.toBeUndefined()
  })

  it('rejects the correct code after 10 minutes', async () => {
    await service.issue(EMAIL, 'register')
    at(601)
    await expect(service.verify(EMAIL, 'register', testApp.email.lastCode())).rejects.toThrow(
      INVALID,
    )
  })

  it('rejects a replay of a code that was already used', async () => {
    await service.issue(EMAIL, 'register')
    const code = testApp.email.lastCode()
    await service.verify(EMAIL, 'register', code)
    await expect(service.verify(EMAIL, 'register', code)).rejects.toThrow(INVALID)
  })

  it('rejects a code issued for a different purpose', async () => {
    await service.issue(EMAIL, 'register')
    await expect(service.verify(EMAIL, 'reset_password', testApp.email.lastCode())).rejects.toThrow(
      INVALID,
    )
  })

  it('rejects when no code was ever issued for the email', async () => {
    await expect(service.verify('nobody@example.com', 'register', '123456')).rejects.toThrow(
      INVALID,
    )
  })

  it('invalidates the code after 5 wrong attempts, even for the correct code', async () => {
    await service.issue(EMAIL, 'register')
    const code = testApp.email.lastCode()

    for (let i = 0; i < 5; i++) {
      await expect(service.verify(EMAIL, 'register', wrongFor(code))).rejects.toThrow(INVALID)
    }
    await expect(service.verify(EMAIL, 'register', code)).rejects.toThrow(INVALID)
  })

  it('still accepts the correct code after 4 wrong attempts', async () => {
    await service.issue(EMAIL, 'register')
    const code = testApp.email.lastCode()
    for (let i = 0; i < 4; i++) {
      await service.verify(EMAIL, 'register', wrongFor(code)).catch(() => undefined)
    }

    await expect(service.verify(EMAIL, 'register', code)).resolves.toBeUndefined()
  })

  it('lets at most 5 concurrent guesses be evaluated against one code', async () => {
    await service.issue(EMAIL, 'register')
    const code = testApp.email.lastCode()

    // 20 个请求都读到还没尝试过的验证码之后才放行占用次数
    const claim = hold(testApp.app.get(VerificationCodeRepository), 'claimAttempt', 20)

    const pending = Promise.allSettled(
      Array.from({ length: 20 }, () => service.verify(EMAIL, 'register', wrongFor(code))),
    )
    await claim.reached
    claim.release()
    await pending

    const [row] = await rows()
    expect(row.attempts).toBe(5)
    await expect(service.verify(EMAIL, 'register', code)).rejects.toThrow(INVALID)
  })
})

describe('purgeOld', () => {
  it('deletes rows older than 24 hours and keeps recent ones', async () => {
    const insertQuota = () =>
      testApp.dataSource.query('INSERT INTO auth_email_quota (created_at) VALUES ($1)', [
        testApp.clock.now(),
      ])
    await service.issue(EMAIL, 'register')
    await insertQuota()
    at(25 * 3600)
    await service.issue('bob@example.com', 'register')
    await insertQuota()

    expect(await rows()).toHaveLength(2)
    await service.purgeOld()

    expect((await rows()).map((row) => row.email)).toEqual(['bob@example.com'])
    expect(await testApp.dataSource.query('SELECT id FROM auth_email_quota')).toHaveLength(1)
  })

  // 只看调度器里实际注册的任务：直接调 purgeOld() / purgePending() 发现不了 @Cron 被去掉
  it('调度器里每天 3 点的任务有两个：清掉旧验证码和发信记录，也清掉 24 小时未确认的密钥', async () => {
    const jobs = [...testApp.app.get(SchedulerRegistry).getCronJobs().values()]
    expect(jobs.map((job) => job.cronTime.source)).toEqual(['0 03 * * *', '0 03 * * *'])

    await service.issue(EMAIL, 'register')
    await testApp.dataSource.query('INSERT INTO auth_email_quota (created_at) VALUES ($1)', [
      testApp.clock.now(),
    ])
    const [{ id }] = await testApp.dataSource.query<{ id: string }[]>(
      "INSERT INTO users (email, password_hash) VALUES ($1, 'x') RETURNING id",
      ['pending-totp@example.com'],
    )
    // 和 setup 一样：取得密钥后 10 分钟失效，不确认
    await testApp.dataSource.query(
      "INSERT INTO user_totp (user_id, secret_ciphertext, pending_expires_at) VALUES ($1, 'x', $2)",
      [id, new Date(testApp.clock.now().getTime() + 10 * 60 * 1000)],
    )
    at(25 * 3600)
    const lastStep = vi.spyOn(testApp.app.get(SessionService), 'purgeExpired')
    // 注册顺序不固定，两个都触发
    await Promise.all(jobs.map((job) => job.fireOnTick()))

    await expect.poll(rows).toHaveLength(0)
    await expect
      .poll(() =>
        testApp.dataSource.query('SELECT user_id FROM user_totp WHERE user_id = $1', [id]),
      )
      .toHaveLength(0)
    // fireOnTick 不等任务跑完；剩下的步骤会撞进下一条用例装的替身里
    await expect.poll(() => lastStep.mock.calls.length).toBe(1)
    await lastStep.mock.results[0].value
    lastStep.mockRestore()
    expect(await testApp.dataSource.query('SELECT id FROM auth_email_quota')).toHaveLength(0)
  })

  it.each(['codes', 'quota', 'sessions'])('%s 清理失败不影响另外两项', async (failing) => {
    const steps = {
      codes: vi.spyOn(testApp.app.get(VerificationCodeRepository), 'deleteCreatedBefore'),
      quota: vi.spyOn(testApp.app.get(EmailQuotaRepository), 'deleteCreatedBefore'),
      sessions: vi.spyOn(testApp.app.get(SessionService), 'purgeExpired'),
    }
    steps[failing as keyof typeof steps].mockRejectedValueOnce(new Error('boom'))
    const output = captureOutput()
    try {
      await service.purgeOld()

      for (const step of Object.values(steps)) expect(step).toHaveBeenCalledOnce()
      expect(output.lines().filter((line) => line.includes('purge_failed'))).toHaveLength(1)
    } finally {
      vi.restoreAllMocks()
    }
  })
})

describe('按请求语言', () => {
  it('英文请求发英文邮件，验证码照样是 6 位数字', async () => {
    await runWithLanguage('en', () => service.issue(EMAIL, 'reset_password'))
    expect(testApp.email.sent[0].subject).toBe('[curryxu.com] Verification code')
    expect(testApp.email.sent[0].text).toContain('resetting your curryxu.com password')
    expect(testApp.email.lastCode()).toMatch(/^\d{6}$/)
  })

  it('验证码错误的提示按请求语言，中文常量不变', async () => {
    await service.issue(EMAIL, 'register')
    await expect(
      runWithLanguage('en', () => service.verify(EMAIL, 'register', '000000x')),
    ).rejects.toThrow('The verification code is incorrect or has expired.')
    await expect(service.verify(EMAIL, 'register', '000000x')).rejects.toThrow(INVALID)
  })
})
