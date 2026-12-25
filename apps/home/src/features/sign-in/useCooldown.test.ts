import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCooldown } from './useCooldown'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const setup = () => renderHook(() => useCooldown()).result
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('发送邮箱验证码 / 倒计时', () => {
  it('每秒减一，到 0 停下', () => {
    const cooldown = setup()
    expect(cooldown.current.secondsLeft).toBe(0)
    act(() => cooldown.current.start(60))
    expect(cooldown.current.secondsLeft).toBe(60)
    pass(1000)
    expect(cooldown.current.secondsLeft).toBe(59)
    pass(58_000)
    expect(cooldown.current.secondsLeft).toBe(1)
    pass(1000)
    expect(cooldown.current.secondsLeft).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([0, -1, 61, 1800, NaN])('start(%s) 不倒计时', (seconds) => {
    const cooldown = setup()
    act(() => cooldown.current.start(seconds))
    expect(cooldown.current.secondsLeft).toBe(0)
  })

  it('去邮件应用看验证码时计时器停住，回来后按实际时间显示', () => {
    const cooldown = setup()
    act(() => cooldown.current.start(60))
    vi.setSystemTime(Date.now() + 40_000)
    pass(1000)
    expect(cooldown.current.secondsLeft).toBe(19)
  })

  it('离开页面后不留计时器', () => {
    const { result, unmount } = renderHook(() => useCooldown())
    act(() => result.current.start(60))
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
