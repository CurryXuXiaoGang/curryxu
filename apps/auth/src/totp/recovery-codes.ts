import { createHash, randomBytes } from 'node:crypto'
import { base32Encode } from './totp.util'

const COUNT = 10

// 每个 10 个 base32 字符，即 50 位随机
function newRecoveryCode(): string {
  const chars = base32Encode(randomBytes(7)).toLowerCase()
  return `${chars.slice(0, 5)}-${chars.slice(5, 10)}`
}

export function newRecoveryCodes(): string[] {
  return Array.from({ length: COUNT }, newRecoveryCode)
}

// 随机量够大，不需要慢哈希
export function hashRecoveryCode(input: string): string {
  const normalized = input.replace(/[\s-]/g, '').toLowerCase()
  return createHash('sha256').update(normalized).digest('hex')
}
