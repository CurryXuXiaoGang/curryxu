import { apiError } from '../http/api-exception.filter'
import { type MessageKey, t } from '../i18n/messages'

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 64

type Violation = [MessageKey, Record<string, number>?]

function violation(password: string): Violation | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return ['auth.passwordTooShort', { min: PASSWORD_MIN_LENGTH }]
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return ['auth.passwordTooLong', { max: PASSWORD_MAX_LENGTH }]
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return ['auth.passwordNeedsBoth']
  return null
}

// 返回 null 表示合规，否则返回给用户看的提示（按当前请求语言）
export function passwordRuleError(password: string): string | null {
  const found = violation(password)
  return found && t(...found)
}

export function assertValidPassword(password: string): void {
  const found = violation(password)
  if (found) throw apiError(400, ...found)
}
