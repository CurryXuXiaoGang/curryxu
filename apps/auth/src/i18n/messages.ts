import type { Language } from './language'
import { currentLanguage } from './language-context'

type Entry = { zh: string; en: string }

export const MESSAGES = {
  'auth.invalidEmail': { zh: '邮箱格式不正确', en: 'Invalid email address' },
  'auth.loginFailed': { zh: '邮箱或密码错误', en: 'Incorrect email or password' },
  'auth.emailTaken': { zh: '该邮箱已注册', en: 'This email is already registered' },
  'auth.locked': {
    zh: '登录失败次数过多，账号已临时锁定，请 {minutes} 分钟后再试',
    en: 'Too many failed attempts. Your account is temporarily locked. Try again in {minutes} minutes.',
  },
  'auth.refreshExpired': {
    zh: 'refresh token 已过期，请重新登录',
    en: 'Your session has expired. Please log in again.',
  },
  'auth.tokenInvalid': { zh: 'token 无效或已过期', en: 'Invalid or expired token' },
  'auth.codeInvalid': {
    zh: '验证码错误或已过期',
    en: 'The verification code is incorrect or has expired.',
  },
  'auth.codeTooFrequent': {
    zh: '发送太频繁，请 {seconds} 秒后再试',
    en: "You're requesting codes too fast. Try again in {seconds} seconds.",
  },
  'auth.codeTooMany': {
    zh: '该邮箱发送验证码次数过多，请稍后再试',
    en: 'Too many codes have been sent to this email. Please try again later.',
  },
  'auth.mailFailed': {
    zh: '邮件发送失败，请稍后重试',
    en: "Couldn't send the email. Please try again later.",
  },
  'auth.passwordTooShort': {
    zh: '密码至少需要 {min} 位',
    en: 'Password must be at least {min} characters',
  },
  'auth.passwordTooLong': {
    zh: '密码最多 {max} 位',
    en: 'Password can be at most {max} characters',
  },
  'auth.passwordNeedsBoth': {
    zh: '密码需要同时包含字母和数字',
    en: 'Password needs both letters and numbers',
  },
  'user.nameInvalid': {
    zh: '名字需要 1 到 20 个字符，不能包含换行',
    en: "Names must be 1 to 20 characters and can't contain line breaks",
  },
  'email.purpose.register': {
    zh: '注册 curryxu.com 账号',
    en: 'signing up for a curryxu.com account',
  },
  'email.purpose.reset_password': {
    zh: '重置 curryxu.com 账号密码',
    en: 'resetting your curryxu.com password',
  },
  'email.verification.subject': {
    zh: '【curryxu.com】验证码',
    en: '[curryxu.com] Verification code',
  },
  'email.verification.body': {
    zh: '您正在{purpose}，验证码是 {code}，10 分钟内有效。\n如非本人操作，请忽略这封邮件。',
    en: "You're {purpose}. Your verification code is {code}, valid for 10 minutes.\nIf this wasn't you, please ignore this email.",
  },
  'rate.tooMany': {
    zh: '请求太频繁，请稍后再试',
    en: 'Too many requests. Please try again later.',
  },
  'request.invalid': { zh: '请求格式不正确', en: 'Invalid request' },
  'server.error': {
    zh: '服务暂时不可用，请稍后再试',
    en: 'Something went wrong. Please try again later.',
  },
  'terms.required': {
    zh: '请先阅读并同意最新版用户协议',
    en: 'Please read and agree to the latest Terms of Service.',
  },
  'request.forbidden': { zh: '没有权限', en: 'Not allowed' },
  'totp.passwordWrong': { zh: '密码错误', en: 'Wrong password' },
  'totp.codeRejected': { zh: '验证码错误或已用过', en: 'That code is wrong or already used' },
  'totp.setupExpired': {
    zh: '设置已过期，请重新开始',
    en: 'Setup expired. Please start again.',
  },
  'totp.alreadyEnabled': {
    zh: '两步验证已经开启',
    en: 'Two-step verification is already on',
  },
  'totp.notEnabled': { zh: '两步验证没有开启', en: 'Two-step verification is not on' },
  'totp.required': { zh: '请输入两步验证码', en: 'Enter your two-step verification code' },
  'totp.appSuffix': {
    zh: '请把验证器里的 6 位验证码直接接在密码后面再登录',
    en: 'Add the 6-digit code from your authenticator right after your password',
  },
  'totp.tooMany': {
    zh: '验证码错误次数过多，请 24 小时后再试，或重置密码',
    en: 'Too many wrong codes. Try again in 24 hours, or reset your password.',
  },
} as const satisfies Record<string, Entry>

export type MessageKey = keyof typeof MESSAGES

export function t(
  key: MessageKey,
  params?: Record<string, string | number>,
  language: Language = currentLanguage(),
): string {
  const template: string = MESSAGES[key][language]
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    name in params ? String(params[name]) : placeholder,
  )
}
