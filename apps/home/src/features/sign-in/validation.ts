import type { MessageKey } from '../../lib/i18n'

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(raw.trim())
}

export function validateLogin(input: {
  email: string
  password: string
  /** 只在验证码框出现后传 */
  code?: string
}): {
  email?: MessageKey
  password?: MessageKey
  code?: MessageKey
} {
  return {
    ...(!isValidEmail(input.email) && { email: 'emailInvalid' }),
    ...(input.password === '' && { password: 'passwordRequired' }),
    ...(input.code?.trim() === '' && { code: 'totpCodeRequired' }),
  }
}

/** trim 也去掉全角空格；中间的空白留给校验 */
export function normalizeCode(raw: string): string {
  return raw.trim()
}

// 密码与昵称的规则和登录服务一致（约定 §11）
export function validatePassword(raw: string): MessageKey | null {
  if (raw.length < 8) return 'passwordTooShort'
  if (raw.length > 64) return 'passwordTooLong'
  if (!/[a-zA-Z]/.test(raw) || !/[0-9]/.test(raw)) return 'passwordNeedsLetterAndDigit'
  return null
}

export function validateNickname(raw: string): MessageKey | null {
  const name = raw.trim()
  if (name === '') return 'nicknameRequired'
  if (/[\p{Cc}\p{Zl}\p{Zp}]/u.test(name)) return 'nicknameHasLineBreak'
  // 按码点计数，一个表情算一个字符
  if ([...name].length > 20) return 'nicknameTooLong'
  return null
}

/** 返回第一个问题；顺序是协议、邮箱、验证码、昵称、密码 */
export function validateRegister(input: {
  agreed: boolean
  email: string
  code: string
  nickname: string
  password: string
}): { field: 'agreed' | 'email' | 'code' | 'nickname' | 'password'; message: MessageKey } | null {
  if (!input.agreed) return { field: 'agreed', message: 'agreementRequired' }
  if (!isValidEmail(input.email)) return { field: 'email', message: 'emailInvalid' }
  if (!/^\d{6}$/.test(normalizeCode(input.code))) return { field: 'code', message: 'codeInvalid' }
  const nickname = validateNickname(input.nickname)
  if (nickname) return { field: 'nickname', message: nickname }
  const password = validatePassword(input.password)
  if (password) return { field: 'password', message: password }
  return null
}

/** 返回第一个问题；顺序是邮箱、验证码、新密码 */
export function validateReset(input: {
  email: string
  code: string
  newPassword: string
}): { field: 'email' | 'code' | 'password'; message: MessageKey } | null {
  if (!isValidEmail(input.email)) return { field: 'email', message: 'emailInvalid' }
  if (!/^\d{6}$/.test(normalizeCode(input.code))) return { field: 'code', message: 'codeInvalid' }
  const password = validatePassword(input.newPassword)
  if (password) return { field: 'password', message: password }
  return null
}
