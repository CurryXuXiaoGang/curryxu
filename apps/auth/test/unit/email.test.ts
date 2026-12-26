import { Logger } from '@nestjs/common'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SendEmailCommand } from '@aws-sdk/client-sesv2'
import { type AuthConfig, loadConfig } from '../../src/config'
import { createEmailSender } from '../../src/email/email-sender.factory'
import { MockEmailSender } from '../../src/email/mock-email-sender'
import { SesEmailSender } from '../../src/email/ses-email-sender'

const cfg = (values: Partial<AuthConfig>) => values as AuthConfig
const sesConfig = cfg({
  emailProvider: 'ses',
  sesRegion: 'us-east-1',
  sesFrom: 'no-reply@example.com',
})

function fakeClient() {
  return {
    send: vi.fn<
      (command: SendEmailCommand, options?: { abortSignal?: AbortSignal }) => Promise<object>
    >(() => Promise.resolve({})),
  }
}

async function sentInput(message: Parameters<SesEmailSender['send']>[0]) {
  const client = fakeClient()
  await new SesEmailSender(sesConfig, client).send(message)
  expect(client.send).toHaveBeenCalledOnce()
  return client.send.mock.calls[0][0].input
}

afterEach(() => vi.restoreAllMocks())

describe('MockEmailSender', () => {
  it('writes recipient and body (including the code) to the log', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    await new MockEmailSender().send({ to: 'a@example.com', subject: 's', text: '验证码 123456' })
    expect(warn).toHaveBeenCalledOnce()
    const logged = String(warn.mock.calls[0][0])
    expect(logged).toContain('a@example.com')
    expect(logged).toContain('123456')
  })
})

describe('SesEmailSender', () => {
  it('sends a SendEmailCommand with the right from / to / subject / body', async () => {
    const input = await sentInput({
      to: 'user@example.com',
      subject: '验证码',
      text: '123456',
      html: '<b>123456</b>',
    })

    expect(input.FromEmailAddress).toBe('no-reply@example.com')
    expect(input.Destination?.ToAddresses).toEqual(['user@example.com'])
    expect(input.Content?.Simple?.Subject?.Data).toBe('验证码')
    expect(input.Content?.Simple?.Body?.Text?.Data).toBe('123456')
    expect(input.Content?.Simple?.Body?.Html?.Data).toBe('<b>123456</b>')
  })

  it('omits the Html body when none is given', async () => {
    const input = await sentInput({ to: 'u@example.com', subject: 's', text: 't' })
    expect(input.Content?.Simple?.Body?.Html).toBeUndefined()
  })

  it('gives up after 10 seconds', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const client = fakeClient()
    await new SesEmailSender(sesConfig, client).send({
      to: 'u@example.com',
      subject: 's',
      text: 't',
    })

    expect(timeout).toHaveBeenCalledWith(10_000)
    expect(client.send.mock.calls[0][1]?.abortSignal).toBe(timeout.mock.results[0].value)
  })

  it('propagates provider errors to the caller', async () => {
    const client = { send: vi.fn().mockRejectedValue(new Error('MessageRejected')) }
    await expect(
      new SesEmailSender(sesConfig, client).send({ to: 'u@example.com', subject: 's', text: 't' }),
    ).rejects.toThrow('MessageRejected')
  })

  it('fails fast when region or from_address is missing', () => {
    expect(() => new SesEmailSender(cfg({ emailProvider: 'ses', sesRegion: 'us-east-1' }))).toThrow(
      /SES_FROM_ADDRESS/,
    )
  })

  it.each([
    [
      'an English',
      '[curryxu.com] Verification code',
      'Your verification code is 123456.\nIt is valid for 10 minutes.',
      '<p>Your verification code is <b>123456</b>.<br>It is valid for 10 minutes.</p>',
    ],
    [
      'a Chinese',
      '【curryxu.com】验证码',
      '您的验证码是 123456，10 分钟内有效。\n如非本人操作，请忽略这封邮件。',
      '<p>您的验证码是 <b>123456</b>，10 分钟内有效。</p>',
    ],
  ])(
    'sets Charset UTF-8 on Subject, Body.Text and Body.Html for %s message',
    async (_, subject, text, html) => {
      const simple = (await sentInput({ to: 'user@example.com', subject, text, html })).Content
        ?.Simple
      expect(simple?.Subject?.Data).toBe(subject)
      expect(simple?.Subject?.Charset).toBe('UTF-8')
      expect(simple?.Body?.Text?.Charset).toBe('UTF-8')
      expect(simple?.Body?.Html?.Charset).toBe('UTF-8')
    },
  )
})

describe('createEmailSender', () => {
  it('returns the SES sender for provider=ses', () => {
    expect(createEmailSender(sesConfig)).toBeInstanceOf(SesEmailSender)
  })

  it('returns the mock sender for provider=mock outside production', () => {
    const sender = createEmailSender(cfg({ emailProvider: 'mock', appEnv: 'local' }))
    expect(sender).toBeInstanceOf(MockEmailSender)
  })

  it('refuses to start with provider=mock in production mode', () => {
    expect(() => createEmailSender(cfg({ emailProvider: 'mock', appEnv: 'production' }))).toThrow(
      /production/,
    )
  })

  // 未指明环境与未知取值都在读配置时拒绝
  it('treats a missing app.mode as production (mock is refused)', () => {
    expect(() => loadConfig({ EMAIL_PROVIDER: 'mock' })).toThrow(/EMAIL_PROVIDER/)
  })

  it('rejects an unknown provider', () => {
    expect(() => loadConfig({ APP_ENV: 'local', EMAIL_PROVIDER: 'smtp' })).toThrow(/EMAIL_PROVIDER/)
  })
})
