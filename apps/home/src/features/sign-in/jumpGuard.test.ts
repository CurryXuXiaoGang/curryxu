import { beforeEach, describe, expect, it } from 'vitest'
import { createJumpGuard } from './jumpGuard'

const A = 'https://mysecretary.curryxu.com/'
const B = 'https://blog.curryxu.com/'

beforeEach(() => sessionStorage.clear())

describe('登录不来回跳 / 30 秒兜底', () => {
  it('同一去向 29999 毫秒内第二次不放行，30000 毫秒后放行', () => {
    let now = 1_000_000
    // 每次打开页面都是新的 guard，只靠会话存储记住
    const allow = (target: string) => createJumpGuard(sessionStorage, () => now).allow(target)
    expect(allow(A)).toBe(true)
    now += 29_999
    expect(allow(A)).toBe(false)
    now += 1
    expect(allow(A)).toBe(true)
  })

  it('不同去向放行，两个去向轮流跳也会停', () => {
    const guard = createJumpGuard(sessionStorage, () => 1_000_000)
    expect(guard.allow(A)).toBe(true)
    expect(guard.allow(B)).toBe(true)
    expect(guard.allow(A)).toBe(false)
  })

  it('系统时间被往回调过：旧记录不会一直拦着', () => {
    createJumpGuard(sessionStorage, () => 90_000_000).allow(A)
    expect(createJumpGuard(sessionStorage, () => 1_000_000).allow(A)).toBe(true)
  })

  it('只在 cx.autojump 里记去向和时间', () => {
    createJumpGuard(sessionStorage, () => 5).allow(A)
    expect(Object.keys(sessionStorage)).toEqual(['cx.autojump'])
    expect(JSON.parse(sessionStorage.getItem('cx.autojump')!)).toEqual([[A, 5]])
  })
})

describe('登录不来回跳 / 会话存储不可用', () => {
  it('没有存储时放行', () => {
    expect(createJumpGuard(null).allow(A)).toBe(true)
  })

  it('读写抛异常时放行', () => {
    const fail = () => {
      throw new DOMException('denied', 'SecurityError')
    }
    const readOnly = { getItem: () => null, setItem: fail } as unknown as Storage
    const broken = { getItem: fail, setItem: fail } as unknown as Storage
    expect(createJumpGuard(readOnly).allow(A)).toBe(true)
    expect(createJumpGuard(broken).allow(A)).toBe(true)
  })

  it.each(['不是 JSON', 'null', '{}', '[null,1,["x"]]'])(
    '记录损坏（%s）时当作没有记录',
    (value) => {
      sessionStorage.setItem('cx.autojump', value)
      const guard = createJumpGuard(sessionStorage)
      expect(guard.allow(A)).toBe(true)
      expect(guard.allow(A)).toBe(false)
    },
  )
})
