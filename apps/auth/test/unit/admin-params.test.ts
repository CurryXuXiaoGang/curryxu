import { describe, expect, it } from 'vitest'
import { parseAccountId, parseDays, parsePage } from '../../src/admin/params'

describe('parseDays', () => {
  it.each([
    [undefined, 30],
    ['7', 7],
    ['30', 30],
    ['90', 90],
  ])('%j → %i', (raw, days) => {
    expect(parseDays(raw)).toBe(days)
  })

  it.each(['', '0', '14', '07', '7.0', ' 7', '7d', 7, ['7', '30'], ['7'], { days: '7' }, null])(
    '%j 不收',
    (raw) => {
      expect(parseDays(raw)).toBeNull()
    },
  )
})

describe('parsePage', () => {
  it.each([
    [undefined, 1],
    ['1', 1],
    ['42', 42],
    ['999999', 999999],
  ])('%j → %i', (raw, page) => {
    expect(parsePage(raw)).toBe(page)
  })

  it.each(['', '0', '-1', '01', '1.5', '1e3', 'abc', '1000000', 1, ['1'], null])(
    '%j 不收',
    (raw) => {
      expect(parsePage(raw)).toBeNull()
    },
  )
})

describe('parseAccountId', () => {
  it.each(['1', '10001', '9999999999999999999'])('%j 收下', (raw) => {
    expect(parseAccountId(raw)).toBe(raw)
  })

  it.each([
    undefined,
    null,
    '',
    '0',
    '-1',
    '01',
    ' 1',
    '1 ',
    '1\n',
    '1.0',
    'abc',
    '10000000000000000000',
    1,
    ['1'],
  ])('%j 不收', (raw) => {
    expect(parseAccountId(raw)).toBeNull()
  })
})
