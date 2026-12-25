import { describe, expect, it } from 'vitest'
import {
  isValidEmail,
  normalizeCode,
  validateLogin,
  validateNickname,
  validatePassword,
  validateRegister,
  validateReset,
} from './validation'

describe('邮箱密码登录 / 输入校验', () => {
  it.each(['alice@example.com', ' alice@example.com ', '　a.b+c@mail.example.com　'])(
    '合格的邮箱：「%s」',
    (email) => {
      expect(isValidEmail(email)).toBe(true)
    },
  )

  it.each([
    '',
    ' ',
    'alice',
    'alice@',
    '@example.com',
    'alice@example',
    'alice@.com',
    'alice@example.',
    'a@b@example.com',
    'a b@example.com',
  ])('不合格的邮箱：「%s」', (email) => {
    expect(isValidEmail(email)).toBe(false)
  })

  it('返回字典键；密码只检查是否为空', () => {
    expect(validateLogin({ email: 'alice@', password: '' })).toEqual({
      email: 'emailInvalid',
      password: 'passwordRequired',
    })
    expect(validateLogin({ email: 'alice@example.com', password: ' ' })).toEqual({})
  })
})

describe('验证码前后的空白被去掉', () => {
  it.each([
    ['　123456 ', '123456'],
    ['\t123456\n', '123456'],
    ['123 456', '123 456'],
  ])('normalizeCode(%j) → %j', (raw, code) => {
    expect(normalizeCode(raw)).toBe(code)
  })
})

describe('邮箱验证码注册 / 输入校验', () => {
  const valid = {
    agreed: true,
    email: ' alice@example.com ',
    code: '　123456 ',
    nickname: '小艾',
    password: 'abc12345',
  }

  it('全部合格返回 null', () => {
    expect(validateRegister(valid)).toBeNull()
  })

  it('只提示第一个问题，顺序是协议、邮箱、验证码、昵称、密码', () => {
    const input = { agreed: false, email: 'alice@', code: '123 456', nickname: '', password: 'abc' }
    expect(validateRegister(input)).toEqual({ field: 'agreed', message: 'agreementRequired' })
    input.agreed = true
    expect(validateRegister(input)).toEqual({ field: 'email', message: 'emailInvalid' })
    input.email = valid.email
    expect(validateRegister(input)).toEqual({ field: 'code', message: 'codeInvalid' })
    input.code = valid.code
    expect(validateRegister(input)).toEqual({ field: 'nickname', message: 'nicknameRequired' })
    input.nickname = valid.nickname
    expect(validateRegister(input)).toEqual({ field: 'password', message: 'passwordTooShort' })
  })

  it.each(['', '12345', '1234567', '12345a', '１２３４５６'])('验证码「%s」不合格', (code) => {
    expect(validateRegister({ ...valid, code })?.field).toBe('code')
  })

  it.each([
    ['abc1234', 'passwordTooShort'],
    ['abc12345', null],
    ['a1' + 'a'.repeat(62), null],
    ['a1' + 'a'.repeat(63), 'passwordTooLong'],
    ['abcdefgh', 'passwordNeedsLetterAndDigit'],
    ['12345678', 'passwordNeedsLetterAndDigit'],
  ])('validatePassword(%j) → %s', (raw, expected) => {
    expect(validatePassword(raw)).toBe(expected)
  })

  it.each([
    ['', 'nicknameRequired'],
    [' 　\u00a0', 'nicknameRequired'],
    [' 小 艾 ', null],
    ['汉'.repeat(20), null],
    ['😀'.repeat(20), null],
    ['汉'.repeat(21), 'nicknameTooLong'],
    ['😀'.repeat(21), 'nicknameTooLong'],
    ['小\n艾', 'nicknameHasLineBreak'],
    ['小\t艾', 'nicknameHasLineBreak'],
    ['小\u0085艾', 'nicknameHasLineBreak'],
    ['小\u007f艾', 'nicknameHasLineBreak'],
    ['小\u2028艾', 'nicknameHasLineBreak'],
    ['小\u2029艾', 'nicknameHasLineBreak'],
    ['汉'.repeat(10) + '\u2028' + '汉'.repeat(11), 'nicknameHasLineBreak'],
    ['小艾\u2028', null],
  ])('validateNickname(%j) → %s', (raw, expected) => {
    expect(validateNickname(raw)).toBe(expected)
  })
})

describe('用验证码重置密码 / 输入校验', () => {
  const VALID = { email: 'alice@example.com', code: '　123456 ', newPassword: 'abc12345' }

  it.each([
    [{}, null],
    [
      { email: 'alice@', code: '1', newPassword: '' },
      { field: 'email', message: 'emailInvalid' },
    ],
    [
      { code: '123 456', newPassword: '' },
      { field: 'code', message: 'codeInvalid' },
    ],
    [{ newPassword: 'abc1234' }, { field: 'password', message: 'passwordTooShort' }],
  ])('validateReset(%j)：按邮箱、验证码、密码顺序报第一个问题', (input, expected) => {
    expect(validateReset({ ...VALID, ...input })).toEqual(expected)
  })
})
