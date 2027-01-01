import { describe, expect, it } from 'vitest'
import { range } from '../../src/admin/range'

describe('到昨天为止的北京日历日', () => {
  it.each([
    // 北京 2027-01-01 23:59:59.999
    ['2027-01-01T15:59:59.999Z', 7, '2026-12-25', '2026-12-31', '2026-12-24T16:00', '12-31T16:00'],
    // 北京 2027-01-02 00:00
    ['2027-01-01T16:00:00.000Z', 7, '2026-12-26', '2027-01-01', '2026-12-25T16:00', '01-01T16:00'],
  ])('%s 起算 %i 天', (now, days, from, to, start, end) => {
    const found = range(new Date(now), days)
    expect({ from: found.from, to: found.to }).toEqual({ from, to })
    expect(found.start.toISOString()).toBe(`${start}:00.000Z`)
    expect(found.end.toISOString().slice(5)).toBe(`${end}:00.000Z`)
  })

  it('30 天和 90 天：含两头正好这么多天', () => {
    const now = new Date('2027-03-01T04:00:00Z')
    expect(range(now, 30)).toMatchObject({ from: '2027-01-30', to: '2027-02-28' })
    expect(range(now, 90)).toMatchObject({ from: '2026-12-01', to: '2027-02-28' })
  })
})
