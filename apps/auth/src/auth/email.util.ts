import { isEmail } from 'class-validator'
import { apiError } from '../http/api-exception.filter'

// 邮箱统一存 trim + 小写后的值
export function normalizeEmail(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (!value || value.length > 254 || !isEmail(value)) {
    throw apiError(400, 'auth.invalidEmail')
  }
  return value
}
