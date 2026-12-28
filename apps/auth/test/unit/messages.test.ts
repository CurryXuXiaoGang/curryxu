import { describe, expect, it } from 'vitest'
import { apiError } from '../../src/http/api-exception.filter'
import { runWithLanguage } from '../../src/i18n/language-context'
import { MESSAGES, t, type MessageKey } from '../../src/i18n/messages'

const CJK = /[一-鿿]/
const params = (s: string) => new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))
const keys = Object.keys(MESSAGES) as MessageKey[]

describe('消息目录', () => {
  it('每个 key 两种语言都写了，且都不是空的', () => {
    for (const key of keys) {
      expect(MESSAGES[key].zh.trim(), key).not.toBe('')
      expect(MESSAGES[key].en.trim(), key).not.toBe('')
    }
  })

  it('英文里没有汉字', () => {
    for (const key of keys) expect(CJK.test(MESSAGES[key].en), key).toBe(false)
  })

  it('两种语言的占位符一致', () => {
    for (const key of keys) expect(params(MESSAGES[key].en), key).toEqual(params(MESSAGES[key].zh))
  })

  it.each([
    ['email.verification.subject', '【curryxu.com】验证码', '[curryxu.com] Verification code'],
    ['email.purpose.register', '注册 curryxu.com 账号', 'signing up for a curryxu.com account'],
    [
      'email.purpose.reset_password',
      '重置 curryxu.com 账号密码',
      'resetting your curryxu.com password',
    ],
    ['rate.tooMany', '请求太频繁，请稍后再试', 'Too many requests. Please try again later.'],
    ['request.invalid', '请求格式不正确', 'Invalid request'],
    ['server.error', '服务暂时不可用，请稍后再试', 'Something went wrong. Please try again later.'],
    [
      'terms.required',
      '请先阅读并同意最新版用户协议',
      'Please read and agree to the latest Terms of Service.',
    ],
    ['request.forbidden', '没有权限', 'Not allowed'],
    ['totp.passwordWrong', '密码错误', 'Wrong password'],
    ['totp.codeRejected', '验证码错误或已用过', 'That code is wrong or already used'],
    ['totp.setupExpired', '设置已过期，请重新开始', 'Setup expired. Please start again.'],
    ['totp.alreadyEnabled', '两步验证已经开启', 'Two-step verification is already on'],
    ['totp.notEnabled', '两步验证没有开启', 'Two-step verification is not on'],
    ['totp.required', '请输入两步验证码', 'Enter your two-step verification code'],
    [
      'totp.appSuffix',
      '请把验证器里的 6 位验证码直接接在密码后面再登录',
      'Add the 6-digit code from your authenticator right after your password',
    ],
    [
      'totp.tooMany',
      '验证码错误次数过多，请 24 小时后再试，或重置密码',
      'Too many wrong codes. Try again in 24 hours, or reset your password.',
    ],
  ] as const)('%s 的文案', (key, zh, en) => {
    expect(MESSAGES[key]).toEqual({ zh, en })
  })
})

describe('t()', () => {
  it('没有请求上下文时是中文', () => {
    expect(t('auth.loginFailed')).toBe('邮箱或密码错误')
  })

  it('跟随请求语言', () => {
    expect(runWithLanguage('en', () => t('auth.loginFailed'))).toBe('Incorrect email or password')
  })

  it('显式传语言优先', () => {
    expect(runWithLanguage('en', () => t('auth.loginFailed', undefined, 'zh'))).toBe(
      '邮箱或密码错误',
    )
  })

  it('替换占位符，数字也行', () => {
    expect(t('auth.codeTooFrequent', { seconds: 40 })).toBe('发送太频繁，请 40 秒后再试')
    expect(t('auth.codeTooFrequent', { seconds: 40 }, 'en')).toBe(
      "You're requesting codes too fast. Try again in 40 seconds.",
    )
  })

  it('没有提供的占位符原样保留，方便发现漏传', () => {
    expect(t('auth.codeTooFrequent', {})).toBe('发送太频繁，请 {seconds} 秒后再试')
  })
})

describe('apiError', () => {
  it('响应体为状态码与按请求语言的提示', () => {
    const error = runWithLanguage('en', () => apiError(401, 'auth.loginFailed'))
    expect(error.getStatus()).toBe(401)
    expect(error.getResponse()).toEqual({ statusCode: 401, message: 'Incorrect email or password' })
  })

  it('429 带 retryAfterSeconds', () => {
    expect(apiError(429, 'auth.locked', { minutes: 15 }, 900).getResponse()).toEqual({
      statusCode: 429,
      message: '登录失败次数过多，账号已临时锁定，请 15 分钟后再试',
      retryAfterSeconds: 900,
    })
  })
})
