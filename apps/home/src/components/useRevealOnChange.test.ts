import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRevealOnChange } from './useRevealOnChange'

function setup(reducedMotion: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reducedMotion && query === '(prefers-reduced-motion: reduce)',
  }))
  const element = document.createElement('div')
  const scrollIntoView = vi.fn()
  element.scrollIntoView = scrollIntoView
  const ref = { current: element }
  const { rerender } = renderHook(({ seq }) => useRevealOnChange(ref, seq), {
    initialProps: { seq: 0 },
  })
  return { scrollIntoView, reveal: (seq: number) => rerender({ seq }) }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('失败提示在操作处可见 / 滚动到可见处', () => {
  it('打开页面（0）不滚动；每次序号变化滚动一次', () => {
    const { scrollIntoView, reveal } = setup(false)
    expect(scrollIntoView).not.toHaveBeenCalled()
    reveal(1)
    reveal(1)
    expect(scrollIntoView.mock.calls).toEqual([[{ block: 'nearest', behavior: 'smooth' }]])
    reveal(2)
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
  })

  it('减少动效时不带动画', () => {
    const { scrollIntoView, reveal } = setup(true)
    reveal(1)
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'auto' })
  })
})
