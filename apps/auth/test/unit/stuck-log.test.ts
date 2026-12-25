import { afterEach, describe, expect, it, vi } from 'vitest'
import { logStuck } from '../../src/account-events/stuck-log'
import { captureOutput } from '../capture-output'

const CREATED = new Date('2026-12-25T00:00:00.000Z')
const EVENT = { id: 'e-1', target: 'mysecretary', attempts: 8, createdAt: CREATED }
const after = (seconds: number) => new Date(CREATED.getTime() + seconds * 1000)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('通知长期失败可见', () => {
  it('1 小时内不报：满 3600 秒仍不写', () => {
    const output = captureOutput()

    logStuck(EVENT, { httpStatus: 404 }, after(3600.999))

    expect(output.text()).toBe('')
  })

  it.each([
    ['httpStatus', { httpStatus: 404 }],
    ['errorName', { errorName: 'TimeoutError' }],
  ])('超过 1 小时：写一行带 %s 的 JSON', (_key, failure) => {
    const output = captureOutput()

    logStuck(EVENT, failure, after(3601))

    const text = output.text()
    expect(text.endsWith('\n')).toBe(true)
    expect(output.lines()).toHaveLength(1)
    expect(JSON.parse(text)).toStrictEqual({
      level: 'error',
      timestamp: after(3601).toISOString(),
      event: 'account_event_stuck',
      eventId: 'e-1',
      target: 'mysecretary',
      attempts: 8,
      ageSeconds: 3601,
      ...failure,
    })
  })

  it('超过 1 小时：传入对象多带的字段不输出', () => {
    const output = captureOutput()
    const event = { ...EVENT, userId: '987654' }
    const failure = { ok: false, httpStatus: 500, body: 'secret-body' }

    logStuck(event, failure, after(3601))

    expect(output.lines()).toHaveLength(1)
    expect(output.text()).not.toMatch(/userId|987654|secret-body|"ok"/)
  })
})
