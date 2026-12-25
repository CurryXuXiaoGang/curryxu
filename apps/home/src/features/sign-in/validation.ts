import type { MessageKey } from '../../lib/i18n'

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(raw.trim())
}

export function validateLogin(input: { email: string; password: string }): {
  email?: MessageKey
  password?: MessageKey
} {
  return {
    ...(!isValidEmail(input.email) && { email: 'emailInvalid' }),
    ...(input.password === '' && { password: 'passwordRequired' }),
  }
}
