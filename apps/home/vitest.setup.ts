import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup, configure } from '@testing-library/react'
import { vi } from 'vitest'
import { resetRenewal } from './src/lib/auth-api/client'

// 主页一打开就向博客取文章：测试里不许真的访问它。要答复的用例自己打桩
const realFetch = globalThis.fetch
globalThis.fetch = (input, init) =>
  String(input instanceof Request ? input.url : input).startsWith('https://blog.curryxu.com/')
    ? Promise.reject(new TypeError('单元测试不访问真实博客'))
    : realFetch(input, init)

// Explicit cleanup in case RTL's auto-cleanup heuristic is ever skipped.
afterEach(() => {
  cleanup()
  // 挂着没答复的退出不带到下一个用例
  resetRenewal()
  // 记住的语言不带到下一个用例
  if (typeof window !== 'undefined') {
    window.localStorage.clear()
    window.sessionStorage.clear()
  }
})

// RTL's asyncWrapper does not advance Vitest fake timers; override to drain
// the queue via the .clock property that @sinonjs/fake-timers adds to setTimeout.
configure({
  asyncWrapper: async (cb) => {
    const result = await cb()
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
      // Advance Vitest fake timers (if active) to fire the 0ms timeout above
      if ('clock' in setTimeout) {
        vi.advanceTimersByTime(0)
      }
    })
    return result
  },
})

// jsdom 没有排版，缺这两个接口；有的测试文件在 node 环境里跑
if (typeof window !== 'undefined') {
  Element.prototype.scrollIntoView ??= () => {}
  window.matchMedia ??= ((media: string) => ({
    matches: false,
    media,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof matchMedia
}
