import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../lib/i18n'
import { Shell } from './Shell'

const json =
  (body: unknown, status = 200) =>
  () =>
    Promise.resolve(new Response(JSON.stringify(body), { status }))

const signedIn = (status: 'active' | 'terms_required') =>
  json({ status, user: { id: '1', email: 'alice@example.com', nickname: '小艾' }, mfa: false })

const anonymous = json({ status: 'anonymous' })

async function open(fetchImpl: () => Promise<Response>, language = 'zh-CN') {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  vi.stubGlobal('fetch', fetchImpl)
  render(
    <I18nProvider>
      <Shell>
        <p>正文</p>
      </Shell>
    </I18nProvider>,
  )
  // 只放过 0 ms：下面用同步的 getByRole，1 秒兜底顶不了答复
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}

const header = () => within(screen.getByRole('banner'))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('页眉的账号入口', () => {
  it('页眉的账号入口 / 已登录时显示账号', async () => {
    await open(signedIn('active'))
    expect(header().getByRole('link', { name: '账号' })).toHaveAttribute('href', '/account')
    expect(header().queryByRole('link', { name: '登录' })).toBeNull()
    expect(screen.getByRole('banner')).not.toHaveTextContent(/alice|小艾/)
  })

  it('页眉的账号入口 / 需要重新确认协议算已登录', async () => {
    await open(signedIn('terms_required'))
    expect(header().getByRole('link', { name: '账号' })).toHaveAttribute('href', '/account')
  })

  it('页眉的账号入口 / 未登录显示登录', async () => {
    await open(anonymous)
    expect(header().getByRole('link', { name: '登录' })).toHaveAttribute('href', '/login')
    expect(header().queryByRole('link', { name: '账号' })).toBeNull()
  })

  it.each([
    ['500', json({}, 500)],
    ['请求抛错', () => Promise.reject(new TypeError('offline'))],
    ['200 但不是 JSON', () => Promise.resolve(new Response('<html>'))],
  ])('页眉的账号入口 / 查询失败显示登录：%s', async (_, fetchImpl) => {
    await open(fetchImpl)
    expect(header().getByRole('link', { name: '登录' })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([
    ['未登录', anonymous, 'Sign in', '/login'],
    ['已登录', signedIn('active'), 'Account', '/account'],
  ])('页眉的账号入口 / 英文界面与手机菜单：%s', async (_, fetchImpl, name, href) => {
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: media.includes('max-width'),
      media,
      addEventListener() {},
      removeEventListener() {},
    }))
    await open(fetchImpl, 'en-US')
    await userEvent.click(header().getByRole('button', { name: 'Menu' }))
    expect(header().getByRole('link', { name })).toHaveAttribute('href', href)
  })
})

const active = { status: 'active', user: { id: '1', email: 'a@b.c', nickname: 'a' }, mfa: false }
const guest = { status: 'anonymous' }

const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

/** 每次查询挂起，由用例决定第几次何时答复 */
function start({ strict = false } = {}) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  const answers: ((body: unknown) => void)[] = []
  const fetch = vi.fn<typeof globalThis.fetch>(
    () =>
      new Promise<Response>((resolve) => {
        answers.push((body) => resolve(new Response(JSON.stringify(body))))
      }),
  )
  vi.stubGlobal('fetch', fetch)
  const app = (
    <I18nProvider>
      <Shell>
        <p>正文</p>
      </Shell>
    </I18nProvider>
  )
  render(strict ? <StrictMode>{app}</StrictMode> : app)
  const answer = async (index: number, body: unknown) => {
    answers[index]!(body)
    await tick(0)
  }
  return { fetch, answer }
}

function viewport(initiallyNarrow: boolean) {
  let narrow = initiallyNarrow
  const listeners = new Set<() => void>()
  vi.stubGlobal('matchMedia', (media: string) => ({
    get matches() {
      return narrow && media.includes('max-width')
    },
    media,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }))
  return (next: boolean) =>
    act(() => {
      narrow = next
      listeners.forEach((listener) => listener())
    })
}

const link = (name: string) => header().queryByRole('link', { name })
const click = (name: string) => fireEvent.click(header().getByRole('button', { name }))

describe('查询登录状态期间的账号入口', () => {
  it('查询登录状态期间的账号入口 / 答复前空着', async () => {
    const { answer } = start()
    await tick(999)
    expect(header().queryByRole('link', { name: /登录|账号/ })).toBeNull()
    const placeholder = screen.getByRole('banner').querySelector<HTMLElement>('a[href="/login"]')!
    expect(placeholder.style.visibility).toBe('hidden')
    // 另一个词一起占位，换字时宽度不变
    expect(placeholder.firstElementChild).toHaveAttribute('data-other', '账号')

    await answer(0, active)
    expect(link('账号')!.firstElementChild).toHaveAttribute('data-other', '登录')
  })

  it('查询登录状态期间的账号入口 / 超过一秒先显示登录', async () => {
    const { answer } = start()
    await tick(1000)
    expect(link('登录')).toHaveAttribute('href', '/login')
    await answer(0, active)
    expect(link('账号')).toHaveAttribute('href', '/account')
    await tick(2000)
    expect(link('账号')).not.toBeNull()
  })

  it('查询登录状态期间的账号入口 / 超过一秒先显示登录：一秒内答复后不再兜底', async () => {
    const { answer } = start()
    await tick(500)
    await answer(0, active)
    await tick(1500)
    expect(link('账号')).not.toBeNull()
    expect(link('登录')).toBeNull()
  })

  it('查询登录状态期间的账号入口 / 切换语言与改变宽度不再查询', async () => {
    const resize = viewport(false)
    const { fetch, answer } = start({ strict: true })
    await answer(0, active)
    click('English')
    expect(link('Account')).not.toBeNull()
    resize(true)
    click('Menu')
    expect(link('Account')).toHaveAttribute('href', '/account')
    // 另一个请求是切换语言时的保存
    expect(fetch.mock.calls.filter(([url]) => url === '/api/auth/session')).toHaveLength(1)
  })

  it('查询登录状态期间的账号入口 / 菜单先展开后答复', async () => {
    viewport(true)
    const { answer } = start()
    click('菜单')
    await answer(0, active)
    expect(header().getByRole('button', { name: '菜单' })).toHaveAttribute('aria-expanded', 'true')
    expect(link('账号')).not.toBeNull()
  })
})

describe('从后退缓存回来时重新确认账号入口', () => {
  const restore = () =>
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })

  async function openSignedIn() {
    const opened = start()
    await opened.answer(0, active)
    return opened
  }

  it('从后退缓存回来时重新确认账号入口 / 退出后按返回', async () => {
    const { fetch, answer } = await openSignedIn()
    restore()
    expect(link('账号')).not.toBeNull()
    await answer(1, guest)
    expect(link('登录')).toHaveAttribute('href', '/login')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('从后退缓存回来时重新确认账号入口 / 恢复后查询迟迟没有答复', async () => {
    const { answer } = await openSignedIn()
    restore()
    await tick(999)
    expect(link('账号')).not.toBeNull()
    await tick(1)
    expect(link('登录')).not.toBeNull()
    await answer(1, active)
    expect(link('账号')).not.toBeNull()
  })

  it('从后退缓存回来时重新确认账号入口 / 旧答复后到', async () => {
    const { answer } = await openSignedIn()
    restore()
    restore()
    await answer(2, guest)
    await answer(1, active)
    expect(link('登录')).not.toBeNull()
    expect(link('账号')).toBeNull()
  })
})
