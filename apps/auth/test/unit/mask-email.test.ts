import { describe, expect, it } from 'vitest'
import { maskEmail } from '../../src/admin/mask-email'

describe('遮邮箱', () => {
  it.each([
    ['abcdef@example.com', 'abc***@example.com'],
    ['a@example.com', '***@example.com'],
    ['ab+tag@example.com', 'ab+***@example.com'],
    ['张三李四@例子.中国', '张三***@例子.中国'],
    ['ab@example.com', 'a***@example.com'],
    ['abc@example.com', 'a***@example.com'],
    // 按码点数，代理对不会被切成两半
    ['😀😁😂@example.com', '😀***@example.com'],
    ['a😀@example.com', 'a***@example.com'],
    // 以最后一个 @ 分开，前面那个 @ 算在本地部分里
    ['a@b@example.com', 'a***@example.com'],
    ['@example.com', '***@example.com'],
    ['no-at-sign.example.com', '***'],
    ['', '***'],
  ])('%s → %s', (email, masked) => {
    expect(maskEmail(email)).toBe(masked)
  })
})
