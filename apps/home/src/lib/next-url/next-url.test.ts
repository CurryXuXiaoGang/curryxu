import { describe, expect, it } from 'vitest'
import { readOrigins } from '../config/origins'
import { parseNext, withNext } from '.'

const online = readOrigins({})
const local = {
  home: 'http://localhost:5174',
  secretary: 'http://localhost:5173',
  blog: 'http://localhost:3001',
}
const query = (next: string) => `?next=${encodeURIComponent(next)}`

describe('登录后的去向 / next 校验（线上地址）', () => {
  it.each([
    ['https://mysecretary.curryxu.com/tasks?id=7', 'https://mysecretary.curryxu.com/tasks?id=7'],
    ['https://curryxu.com:443/account', 'https://curryxu.com/account'],
    ['https://blog.curryxu.com', 'https://blog.curryxu.com/'],
    ['https://blog.curryxu.com/login', 'https://blog.curryxu.com/login'],
    ['https://curryxu.com/login-help', 'https://curryxu.com/login-help'],
  ])('接受 %s', (next, href) => {
    expect(parseNext(query(next), online)).toBe(href)
  })

  it.each([
    'https://evil.example/',
    'https://curryxu.com.evil.example/',
    'https://evilcurryxu.com/',
    'http://blog.curryxu.com/',
    'https://blog.curryxu.com:8443/',
    'https://a@blog.curryxu.com/',
    'https://:p@blog.curryxu.com/',
    '//evil.example',
    '/account',
    'https://curryxu.com/login',
    'https://curryxu.com/login/',
    'https://curryxu.com/%6Cogin?next=x',
    'https://curryxu.com/a/../login',
    'https://curryxu.com/register',
    'https://curryxu.com/forgot-password',
    'https://curryxu.com/api/x',
    'https://curryxu.com/api',
    'https://curryxu.com/api/%0Ax',
    'https://curryxu.com/%',
    'javascript:alert(1)',
    'blob:https://curryxu.com/id',
    'http://localhost:5173/tasks',
    '',
  ])('拒绝 %s', (next) => {
    expect(parseNext(query(next), online)).toBeNull()
  })

  it('长度 2048 接受，2049 拒绝', () => {
    const base = 'https://blog.curryxu.com/'
    const longest = base + 'a'.repeat(2048 - base.length)
    expect(parseNext(query(longest), online)).toBe(longest)
    expect(parseNext(query(`${longest}a`), online)).toBeNull()
  })

  it('两个 next 只取第一个，没有 next 为空', () => {
    const good = 'next=https%3A%2F%2Fblog.curryxu.com%2F'
    const bad = 'next=https%3A%2F%2Fevil.example%2F'
    expect(parseNext(`?${good}&${bad}`, online)).toBe('https://blog.curryxu.com/')
    expect(parseNext(`?${bad}&${good}`, online)).toBeNull()
    expect(parseNext('', online)).toBeNull()
  })
})

describe('登录后的去向 / 本机联调时的地址', () => {
  it.each(['http://localhost:5173/tasks', 'http://localhost:5174/account'])('接受 %s', (next) => {
    expect(parseNext(query(next), local)).toBe(next)
  })

  it.each([
    'http://localhost:5175/',
    'https://localhost:5173/',
    'http://127.0.0.1:5173/',
    'http://localhost:5174/login',
    'https://mysecretary.curryxu.com/',
  ])('拒绝 %s', (next) => {
    expect(parseNext(query(next), local)).toBeNull()
  })
})

describe('登录后的去向 / 切换页面时保留 next', () => {
  it('没有 next 时地址不变，有时编码后附上', () => {
    const next = 'https://mysecretary.curryxu.com/tasks?id=7&a=b'
    const encoded = 'https%3A%2F%2Fmysecretary.curryxu.com%2Ftasks%3Fid%3D7%26a%3Db'
    expect(withNext('/register', null)).toBe('/register')
    expect(withNext('/register', next)).toBe(`/register?next=${encoded}`)
    expect(withNext('/login?reset=1', next)).toBe(`/login?reset=1&next=${encoded}`)
  })
})
