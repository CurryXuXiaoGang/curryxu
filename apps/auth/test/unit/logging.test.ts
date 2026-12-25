import { afterEach, describe, expect, it, vi } from 'vitest'
import { logFailure, logger } from '../../src/logging'
import { captureOutput } from '../capture-output'

class MailError extends Error {
  code = 'EMAIL_REJECTED'
  $metadata = { requestId: 'ses-request-1', httpStatusCode: 400 }
  detail = 'detail alice@example.com'
}

describe('日志不含敏感信息', () => {
  afterEach(() => vi.restoreAllMocks())

  it('日志是单行 JSON，不带颜色码', () => {
    const output = captureOutput()
    logger.log('started', 'Bootstrap')

    const lines = output.lines()
    expect(lines).toHaveLength(1)
    expect(lines[0]).not.toContain('\x1b[')
    expect(JSON.parse(lines[0]!)).toMatchObject({ level: 'log', message: 'started' })
  })

  it('发信失败：只记事件、错误类名、code、SES 请求号和堆栈帧', () => {
    const output = captureOutput()
    logFailure('send_failed', new MailError('rejected alice@example.com\n    at 123456:1:1'))

    const lines = output.lines()
    expect(lines).toHaveLength(1)
    const record = JSON.parse(lines[0]!) as { level: string; message: Record<string, unknown> }
    expect(record.level).toBe('error')
    expect(Object.keys(record.message).sort()).toEqual([
      'code',
      'errorType',
      'event',
      'requestId',
      'stack',
    ])
    expect(record.message).toMatchObject({
      event: 'send_failed',
      errorType: 'MailError',
      code: 'EMAIL_REJECTED',
      requestId: 'ses-request-1',
    })
    expect(record.message.stack).toMatch(/^\s+at /)
    expect(output.text()).not.toContain('alice@example.com')
    expect(output.text()).not.toContain('123456')
  })

  it('消息在抛出后被改过时不记堆栈，免得带出旧消息', () => {
    const output = captureOutput()
    const error = new Error('secret-before')
    void error.stack
    error.message = 'replaced'
    logFailure('failed', error)

    expect(output.text()).not.toContain('secret-before')
  })

  it('抛出的不是 Error 时不记它的内容', () => {
    const output = captureOutput()
    logFailure('failed', 'alice@example.com')

    expect(output.text()).toContain('"errorType":"string"')
    expect(output.text()).not.toContain('alice@example.com')
  })
})
