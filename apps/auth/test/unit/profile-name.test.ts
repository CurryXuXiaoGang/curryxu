import { describe, expect, it } from 'vitest'
import { parseProfileName } from '../../src/auth/profile-name'

describe('parseProfileName', () => {
  it.each([
    ['小明', '小明'],
    ['  小明 ', '小明'],
    ['小 明', '小 明'],
    ['x'.repeat(20), 'x'.repeat(20)],
    ['😀'.repeat(20), '😀'.repeat(20)],
  ])('接受 %j', (raw, expected) => {
    expect(parseProfileName(raw)).toBe(expected)
  })

  it.each([
    '',
    '   ',
    'x'.repeat(21),
    '😀'.repeat(21),
    '阿\n福',
    '阿\t福',
    'a\u2028b',
    'a\u2029b',
    null,
    undefined,
    5,
    {},
  ])('拒绝 %j', (raw) => {
    expect(parseProfileName(raw)).toBeNull()
  })

  it('一个表情符号算 1 个字符', () => {
    expect(parseProfileName('😀')).toBe('😀')
  })
})
