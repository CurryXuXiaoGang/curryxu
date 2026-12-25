import { describe, expect, it } from 'vitest'
import { isValidEmail, validateLogin } from './validation'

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
