import { describe, expect, it } from 'vitest'
import { retryDelaySeconds } from '../../src/account-events/retry-delay'

describe('注销通知不丢失', () => {
  it.each([
    [1, 30],
    [2, 60],
    [7, 1920],
    [8, 3000],
    [100, 3000],
  ])('注销通知不丢失：第 %i 次失败后等 %i 秒', (attempts, seconds) => {
    expect(retryDelaySeconds(attempts)).toBe(seconds)
  })
})
