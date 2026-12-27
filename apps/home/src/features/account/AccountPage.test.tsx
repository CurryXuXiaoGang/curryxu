import { StrictMode } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { navigate } from '../../lib/navigate'
import { AccountPage } from '.'

const LOGIN = '/login?next=https%3A%2F%2Fcurryxu.com%2Faccount'
const user = { id: '10001', email: 'alice@example.com', nickname: '小艾' }

type Reply = { status: number; body: unknown } | 'pending'
const ok = (body: unknown = { success: true }): Reply => ({ status: 200, body })
const BROKEN: Reply = { status: 500, body: { statusCode: 500, message: 'Internal error' } }
const EXPIRED: Reply = {
  status: 401,
  body: { statusCode: 401, message: '登录已过期，请重新登录' },
}

/** 每个接口按顺序回复，用完后重复最后一个 */
function open(replies: Record<string, Reply[]> = {}, language = 'zh-CN', strict = false) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  const all: Record<string, Reply[]> = {
    'auth/session': [ok({ status: 'active', user })],
    'auth/logout': [ok()],
    'auth/account/delete': [ok()],
    'auth/totp': [ok({ enabled: false, recoveryCodesLeft: 0 })],
    ...replies,
  }
  const fetch = vi.fn<typeof globalThis.fetch>((url) => {
    const queue = all[String(url).replace('/api/', '')] ?? []
    const reply = queue.length > 1 ? queue.shift() : queue[0]
    if (reply === undefined) return Promise.reject(new Error(`没有准备 ${String(url)} 的回复`))
    if (reply === 'pending') return new Promise(() => {})
    return Promise.resolve(new Response(JSON.stringify(reply.body), { status: reply.status }))
  })
  vi.stubGlobal('fetch', fetch)
  const page = (
    <I18nProvider>
      <SwitchLang to="en" />
      <AccountPage />
    </I18nProvider>
  )
  render(strict ? <StrictMode>{page}</StrictMode> : page)
  return {
    fetch,
    sent: (op: string) => fetch.mock.calls.filter(([url]) => url === `/api/${op}`).length,
  }
}

const signOut = () => screen.findByRole('button', { name: '退出登录' })
const entry = () => screen.findByRole('button', { name: '注销账号' })
const confirm = () => screen.getByRole('button', { name: '确认注销' })
async function openPanel() {
  await userEvent.click(await entry())
  return screen.getByRole('region', { name: '确认注销账号' })
}
function expectNoAccount() {
  expect(document.body).not.toHaveTextContent(/alice|小艾|注销账号/)
}

let replace: ReturnType<typeof vi.spyOn>
let scrollIntoView: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  replace = vi.spyOn(navigate, 'replace').mockImplementation(() => {})
  scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('账号页与退出', () => {
  it('未登录访问账号页：跳到带 next 的登录页一次，页面里没有账号内容', async () => {
    open({ 'auth/session': [ok({ status: 'anonymous' })] }, 'zh-CN', true)
    expectNoAccount()
    await waitFor(() => expect(replace.mock.calls).toEqual([[LOGIN]]))
    expectNoAccount()
  })

  it.each(['active', 'terms_required'])('%s：显示昵称、修改密码、退出和注销', async (status) => {
    open({ 'auth/session': [ok({ status, user })] })
    expect(await screen.findByText('小艾')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('账号')
    expect(screen.getByRole('link', { name: '修改密码' })).toHaveAttribute(
      'href',
      '/forgot-password',
    )
    expect(await signOut()).toBeInTheDocument()
    expect(await entry()).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })

  it('没有昵称时显示邮箱', async () => {
    open({ 'auth/session': [ok({ status: 'active', user: { ...user, nickname: null } })] })
    expect(await screen.findByText('alice@example.com')).toBeInTheDocument()
  })

  it('拿到登录状态前没有账号内容，超过 1 秒显示「正在检查登录状态」', async () => {
    vi.useFakeTimers()
    open({ 'auth/session': ['pending'] })
    await act(() => vi.advanceTimersByTimeAsync(900))
    expect(screen.queryByRole('status')).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(200))
    expect(screen.getByRole('status')).toHaveTextContent('正在检查登录状态')
    expectNoAccount()
  })

  it('状态查询失败：提示和「重试」，不跳；重试后显示账号', async () => {
    open({ 'auth/session': [BROKEN, ok({ status: 'active', user })] })
    expect(await screen.findByRole('alert')).toHaveTextContent('服务暂时不可用，请稍后重试')
    expectNoAccount()
    expect(replace).not.toHaveBeenCalled()
    expect(document.body).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByText('小艾')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('退出登录：连点只发一次，成功后到主页', async () => {
    const { sent } = open()
    await userEvent.dblClick(await signOut())
    await waitFor(() => expect(replace.mock.calls).toEqual([['/']]))
    expect(sent('auth/logout')).toBe(1)
  })

  it('退出失败：提示紧挨按钮并滚动到可见处，可以再试', async () => {
    const { sent } = open({ 'auth/logout': [BROKEN, ok()] })
    await userEvent.click(await signOut())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('退出失败，请稍后重试')
    expect(alert.nextElementSibling).toBe(await signOut())
    expect(scrollIntoView.mock.contexts.at(-1)).toContainElement(alert)
    expect(replace).not.toHaveBeenCalled()

    await userEvent.click(await signOut())
    await waitFor(() => expect(replace.mock.calls).toEqual([['/']]))
    expect(sent('auth/logout')).toBe(2)
  })

  it('退出后按后退从缓存回来：重新查登录状态，不留着账号内容', async () => {
    open({ 'auth/session': [ok({ status: 'active', user }), ok({ status: 'anonymous' })] })
    await screen.findByText('小艾')
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    expectNoAccount()
    await waitFor(() => expect(replace.mock.calls).toEqual([[LOGIN]]))
  })

  it('从后退缓存回来且语言已在别处改过：用新语言的接口重新查状态', async () => {
    const { fetch } = open()
    await screen.findByText('小艾')
    localStorage.setItem('lang', 'en')
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    await screen.findByRole('button', { name: 'Sign out' })
    const languages = fetch.mock.calls
      .filter(([url]) => url === '/api/auth/session')
      .map(([, init]) => new Headers(init?.headers).get('accept-language'))
    expect(languages).toEqual(['zh-CN', 'en'])
  })
})

describe('注销账号需二次确认', () => {
  it('打开确认说明：焦点在标题，逐字显示说明，还没有发请求', async () => {
    const { sent } = open()
    const panel = await openPanel()
    expect(screen.getByRole('heading', { level: 2, name: '确认注销账号' })).toHaveFocus()
    expect(panel).toHaveTextContent(
      '这个账号在 curryxu.com、我的秘书和博客通用。注销后账号立即停用，三个站的个人数据都会清除，包括「我的秘书」里的聊天记录、任务和日历数据，此操作不可逆。充值订单和点数流水会匿名保留。',
    )
    expect(sent('auth/account/delete')).toBe(0)
  })

  it('取消：说明消失，焦点回到「注销账号」，没有发请求', async () => {
    const { sent } = open()
    await openPanel()
    await userEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(screen.queryByRole('heading', { name: '确认注销账号' })).toBeNull()
    expect(await entry()).toHaveFocus()
    expect(sent('auth/account/delete')).toBe(0)
  })

  it('确认后注销：带着提示回主页', async () => {
    open()
    await openPanel()
    await userEvent.click(confirm())
    await waitFor(() => expect(replace.mock.calls).toEqual([['/?notice=account-deleted']]))
  })

  it('连点只发一次；进行中显示「注销中…」，不能取消或退出', async () => {
    const { sent } = open({ 'auth/account/delete': ['pending'] })
    await openPanel()
    await userEvent.dblClick(confirm())
    expect(screen.getByRole('button', { name: '注销中…' })).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(screen.getByRole('button', { name: '取消' }))
    await userEvent.click(await signOut())
    expect(screen.getByRole('heading', { name: '确认注销账号' })).toBeInTheDocument()
    expect(sent('auth/account/delete')).toBe(1)
    expect(sent('auth/logout')).toBe(0)
  })

  it('注销失败：说明内提示并滚动到可见处，可以再点', async () => {
    const { sent } = open({ 'auth/account/delete': [BROKEN, ok()] })
    const panel = await openPanel()
    await userEvent.click(confirm())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('注销失败，请稍后重试')
    expect(panel).toContainElement(alert)
    expect(scrollIntoView.mock.contexts.at(-1)).toContainElement(alert)
    expect(replace).not.toHaveBeenCalled()

    await userEvent.click(confirm())
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1))
    expect(sent('auth/account/delete')).toBe(2)
  })

  it('开始注销时，之前的退出失败提示消失', async () => {
    open({ 'auth/logout': [BROKEN], 'auth/account/delete': ['pending'] })
    await userEvent.click(await signOut())
    await screen.findByText('退出失败，请稍后重试')
    await openPanel()
    await userEvent.click(confirm())
    expect(screen.queryByText('退出失败，请稍后重试')).toBeNull()
  })

  it('会话已在别处失效：去带 next 的登录页，不提示注销失败', async () => {
    open({ 'auth/account/delete': [EXPIRED] })
    await openPanel()
    await userEvent.click(confirm())
    await waitFor(() => expect(replace.mock.calls).toEqual([[LOGIN]]))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('页面语言跟随访客选择 / 账号页', () => {
  it('英文浏览器：账号页与确认说明是英文', async () => {
    open({}, 'en-US')
    expect(await screen.findByRole('link', { name: 'Change password' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Account')
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Delete account' }))
    expect(
      screen.getByRole('heading', { level: 2, name: 'Delete your account?' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('region')).toHaveTextContent(
      'This account is shared by curryxu.com, mysecretary and the blog. It is disabled as soon as you delete it, and your personal data on all three sites is erased, including your chats, tasks and calendar in mysecretary. This cannot be undone. Top-up orders and credit records are kept anonymously.',
    )
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeInTheDocument()
  })
})

describe('页面语言跟随访客选择 / 账号页切换语言', () => {
  it('打开着的注销确认保留、换成英文，auth/session 只查一次', async () => {
    const { sent } = open({ 'auth/session': [ok({ status: 'active', user }), BROKEN] })
    await openPanel()

    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    await act(() => new Promise((resolve) => setTimeout(resolve)))

    expect(screen.getByRole('region', { name: 'Delete your account?' })).toBeInTheDocument()
    expect(screen.getByText('小艾')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(sent('auth/session')).toBe(1)
  })
})
