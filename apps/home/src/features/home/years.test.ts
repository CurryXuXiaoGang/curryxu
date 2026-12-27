import { describe, expect, it } from 'vitest'
import { yearsSince } from './years'

describe('工作年限自动计算', () => {
  it('工作年限自动计算 / 满年当月起加一', () => {
    expect(yearsSince(new Date(2027, 6, 1))).toBe(16)
  })

  it('工作年限自动计算 / 满年前一天', () => {
    expect(yearsSince(new Date(2027, 5, 30))).toBe(15)
  })
})
