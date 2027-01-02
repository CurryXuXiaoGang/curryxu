import { StrictMode } from 'react'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import form from '../../components/form/form.module.css'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { navigate } from '../../lib/navigate'
import { AccountPage } from '.'

const LOGIN = '/login?next=https%3A%2F%2Fcurryxu.com%2Faccount'
const user = { id: '10001', email: 'alice@example.com', nickname: '小艾' }
const FAMILY = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'
const signedInAs = (extra: object) => ok({ status: 'active', user: { ...user, ...extra } })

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
    'auth/session': [ok({ status: 'active', user, totpEnabled: false })],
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
    sessionStorage.setItem('visitLang', 'en')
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
    expect(screen.getByRole('heading', { level: 3, name: '确认注销账号' })).toHaveFocus()
    expect(panel).toHaveTextContent(
      '这个账号在 curryxu.com、我的秘书和博客通用。注销后账号立即停用，三个站的个人数据都会清除，包括「我的秘书」里的聊天记录、任务和日历数据，以及您在博客的点赞、收藏、评论和关注。您是博客作者的话，文章和图片也会全部删除；想保留文章，请先在博客退出写作。您上架到「我的秘书」插件市场的插件也会停用，已经装了的人不能再使用。此操作不可逆。充值订单和点数流水会匿名保留。',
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

describe('打开页面时账号语言的取得 / 退出后跟系统走', () => {
  const leave = {
    退出: async () => userEvent.click(await signOut()),
    注销: async () => {
      await openPanel()
      await userEvent.click(confirm())
    },
  }

  it.each(['退出', '注销'] as const)('%s成功：立即忘掉本机记着的账号语言', async (action) => {
    localStorage.setItem('accountLang', 'zh')
    open()
    await leave[action]()
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1))
    expect(localStorage.getItem('accountLang')).toBeNull()
  })

  it.each(['退出', '注销'] as const)('%s失败：本机记着的账号语言保留', async (action) => {
    localStorage.setItem('accountLang', 'zh')
    open({ 'auth/logout': [BROKEN], 'auth/account/delete': [BROKEN] })
    await leave[action]()
    await screen.findByRole('alert')
    expect(localStorage.getItem('accountLang')).toBe('zh')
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
      screen.getByRole('heading', { level: 3, name: 'Delete your account?' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Delete your account?' })).toHaveTextContent(
      'This account is shared by curryxu.com, mysecretary and the blog. It is disabled as soon as you delete it, and your personal data on all three sites is erased, including your chats, tasks and calendar in mysecretary, and your likes, saved posts, comments and follows on the blog. If you are a blog author, all your posts and images are deleted too; to keep your posts, stop being an author on the blog first. Plugins you listed in the mysecretary plugin market stop working too, and people who installed them can no longer use them. This cannot be undone. Top-up orders and credit records are kept anonymously.',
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

describe('账号页名片', () => {
  it('账号页名片 / 中文昵称：头像取首字，注册日期按上海时间', async () => {
    open({
      'auth/session': [signedInAs({ nickname: '小明', createdAt: '2026-12-25T17:00:00Z' })],
    })
    expect(await screen.findByRole('heading', { level: 2, name: '小明' })).toBeInTheDocument()
    expect(screen.getByText('小')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('alice@example.com')).toBeInTheDocument()
    expect(screen.getByText('注册于 2026-12-26')).toBeInTheDocument()
  })

  it('账号页名片 / 表情开头：头像是完整的这一个表情', async () => {
    open({ 'auth/session': [signedInAs({ nickname: `${FAMILY}一家` })] })
    expect(await screen.findByText(FAMILY, { exact: true })).toHaveAttribute('aria-hidden', 'true')
  })

  it('账号页名片 / 没有昵称：头像「A」、「还没有昵称」，邮箱只出现一次', async () => {
    open({ 'auth/session': [signedInAs({ nickname: null })] })
    expect(await screen.findByRole('heading', { level: 2, name: '还没有昵称' })).toBeInTheDocument()
    expect(screen.getByText('A', { exact: true })).toBeInTheDocument()
    expect(screen.getAllByText(/alice@example\.com/)).toHaveLength(1)
  })

  it('账号页名片：英文界面的注册日期', async () => {
    open({ 'auth/session': [signedInAs({ createdAt: '2026-12-25T17:00:00Z' })] }, 'en-US')
    expect(await screen.findByText('Joined 2026-12-26')).toBeInTheDocument()
  })
})

describe('账号页的站点入口', () => {
  it('账号页的站点入口 / 去两个站：两个整块链接，带说明，在当前标签页打开', async () => {
    open()
    const secretary = await screen.findByRole('link', { name: /^我的秘书/ })
    const blog = screen.getByRole('link', { name: /^博客/ })
    expect(secretary).toHaveAttribute('href', 'https://mysecretary.curryxu.com')
    // 读屏念到的和看到的是同一段文字
    expect(secretary).toHaveAccessibleName(/^我的秘书\s*用说话就能管日程的 AI 秘书$/)
    expect(blog).toHaveAttribute('href', 'https://blog.curryxu.com')
    expect(blog).toHaveAccessibleName(/^博客\s*文章和笔记$/)
    for (const link of [secretary, blog]) {
      expect(link).not.toHaveAttribute('target')
      expect(link).not.toHaveAttribute('aria-disabled')
    }
  })

  it('账号页的站点入口：英文界面', async () => {
    open({}, 'en-US')
    expect(await screen.findByRole('link', { name: /^mysecretary/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Blog/ })).toHaveTextContent('Posts and notes')
  })
})

describe('账号页给所有者一个进后台的按钮', () => {
  const session = (extra: object) => ({
    'auth/session': [ok({ status: 'active', user, totpEnabled: true, mfa: false, ...extra })],
  })

  it.each([
    ['zh-CN', '管理后台', '退出登录'],
    ['en-US', 'Admin', 'Sign out'],
  ])('所有者点进后台（%s）：「%s」在退出按钮上方', async (language, name, out) => {
    open(session({ owner: true }), language)
    const link = await screen.findByRole('link', { name })
    expect(link).toHaveAttribute('href', '/admin')
    expect(link).toHaveClass(form.secondaryButton)
    expect(link).not.toHaveAttribute('aria-disabled')
    expect(link.compareDocumentPosition(screen.getByRole('button', { name: out }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })

  it('别人：没有指向后台的链接和字样，也没有请求后台接口', async () => {
    const { fetch } = open(session({}))
    await signOut()
    expect(document.querySelector('a[href*="/admin"]')).toBeNull()
    expect(document.body).not.toHaveTextContent('管理后台')
    expect(fetch.mock.calls.filter(([url]) => String(url).includes('admin'))).toEqual([])
  })
})

describe('账号页缺少数据时的显示', () => {
  it('账号页缺少数据时的显示 / 旧版认证服务：不显示日期和两步验证，其余可用', async () => {
    const { sent } = open({ 'auth/session': [ok({ status: 'active', user })] })
    expect(await screen.findByRole('heading', { level: 2, name: '小艾' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/注册于|两步验证|undefined|Invalid Date|NaN/)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('link', { name: /^我的秘书/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^博客/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '修改密码' })).toBeInTheDocument()
    expect(await signOut()).toBeInTheDocument()
    expect(await entry()).toBeInTheDocument()
    expect(sent('auth/totp')).toBe(0)
  })

  it('账号页缺少数据时的显示：totpEnabled 为 false 时有两步验证', async () => {
    open()
    expect(await screen.findByRole('heading', { name: '两步验证 未开启' })).toBeInTheDocument()
  })

  it('账号页缺少数据时的显示 / 读取超过 1 秒：骨架屏和读屏提示，返回前没有账号资料', async () => {
    vi.useFakeTimers()
    open({ 'auth/session': ['pending'] })
    await act(() => vi.advanceTimersByTimeAsync(900))
    expect(document.querySelector('[data-skeleton]')).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(document.querySelector('[data-skeleton]')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('正在检查登录状态')
    expect(screen.queryByRole('link')).toBeNull()
    expectNoAccount()
  })
})

const security = () => screen.findByRole('region', { name: '登录和安全' })
const agreements = () => screen.findByRole('region', { name: '协议和数据' })
const NOTICE = '协议有更新，确认后才能继续使用三个站。'
const pending = (extra: object = {}) => ({
  'auth/session': [ok({ status: 'terms_required', user: { ...user, ...extra } })],
})

describe('账号页的登录和安全', () => {
  it.each([
    ['2026-12-25T17:00:00Z', '上次修改：2026-12-26'],
    [null, '注册后还没改过'],
  ])('账号页的登录和安全 / 改过与没改过：%s 显示「%s」', async (passwordUpdatedAt, text) => {
    open({ 'auth/session': [signedInAs({ passwordUpdatedAt })] })
    const region = await security()
    expect(region).toHaveTextContent(text)
    expect(within(region).getByRole('link', { name: '修改密码' })).toHaveAccessibleDescription(text)
  })

  it('账号页的登录和安全：旧版认证服务没给改密时间，整行说明不显示', async () => {
    open()
    const link = within(await security()).getByRole('link', { name: '修改密码' })
    expect(link).not.toHaveAttribute('aria-describedby')
    expect(document.body).not.toHaveTextContent(/上次修改|还没改过/)
  })

  it('账号页的登录和安全：两步验证面板在这一块里', async () => {
    open()
    const region = await security()
    expect(
      await within(region).findByRole('heading', { name: '两步验证 未开启' }),
    ).toBeInTheDocument()
  })

  it('账号页的登录和安全：英文界面', async () => {
    open({ 'auth/session': [signedInAs({ passwordUpdatedAt: null })] }, 'en-US')
    const region = await screen.findByRole('region', { name: 'Sign-in and security' })
    expect(region).toHaveTextContent('Not changed since you registered')
  })
})

describe('账号页的协议状态', () => {
  const agreed = { termsVersion: '2026-12-27', termsAgreedAt: '2026-12-27T17:00:00Z' }

  it('账号页的协议状态 / 已同意当前版本：版本、日期和两个链接，没有「去确认」', async () => {
    open({ 'auth/session': [signedInAs(agreed)] })
    const region = await agreements()
    expect(region).toHaveTextContent('已同意 2026-12-27 版，2026-12-28 同意')
    expect(within(region).getByRole('link', { name: '用户协议' })).toHaveAttribute(
      'href',
      '/legal/terms',
    )
    expect(within(region).getByRole('link', { name: '隐私政策' })).toHaveAttribute(
      'href',
      '/legal/privacy',
    )
    expect(screen.queryByRole('link', { name: '去确认' })).toBeNull()
    expect(document.body).not.toHaveTextContent('协议有更新')
  })

  it('账号页的协议状态：没有版本字段时只有两个链接', async () => {
    open()
    const region = await agreements()
    expect(region).not.toHaveTextContent(/已同意|尚未同意|undefined/)
    expect(within(region).getAllByRole('link')).toHaveLength(2)
  })

  it('账号页的协议状态 / 需要重新确认：顶部提示和「去确认」，没有改昵称，退出和注销可用', async () => {
    open(pending({ ...agreed, nicknameRev: 0 }))
    const link = await screen.findByRole('link', { name: '去确认' })
    expect(link).toHaveAttribute('href', LOGIN)
    expect(link).not.toHaveAttribute('aria-disabled')
    const notice = screen.getByText(NOTICE)
    // 排在名片前面
    expect(
      notice.compareDocumentPosition(screen.getByRole('heading', { level: 2, name: '小艾' })),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(await agreements()).toHaveTextContent(
      '有新版协议，尚未同意。上次同意的是 2026-12-27 版。',
    )
    expect(screen.queryByRole('button', { name: /昵称/ })).toBeNull()
    expect(document.body).not.toHaveTextContent('我的秘书用同一个昵称')
    expect(await signOut()).not.toHaveAttribute('aria-disabled')
    await openPanel()
  })

  it('账号页的协议状态 / 需要重新确认：从没同意过任何版本时只说尚未同意', async () => {
    open(pending({ termsVersion: null, termsAgreedAt: null }))
    const region = await agreements()
    expect(region).toHaveTextContent('有新版协议，尚未同意。')
    expect(region).not.toHaveTextContent(/上次同意|null/)
  })

  it('账号页的协议状态：英文界面', async () => {
    open(pending({ ...agreed }), 'en-US')
    expect(await screen.findByRole('link', { name: 'Review and confirm' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Agreements and data' })).toHaveTextContent(
      'There are new terms you have not agreed to. You last agreed to version 2026-12-27.',
    )
  })
})

describe('注销账号需二次确认 / 协议和数据里的入口', () => {
  const NOTE = '清除账号和个人数据，不能恢复。'

  it('入口带一句说明；确认就地展开在「协议和数据」里，取消后说明回来', async () => {
    open()
    const region = await agreements()
    expect(within(region).getByRole('button', { name: '注销账号' })).toHaveAccessibleDescription(
      NOTE,
    )
    const panel = await openPanel()
    expect(region).toContainElement(panel)
    expect(screen.queryByText(NOTE)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(screen.getByText(NOTE)).toBeInTheDocument()
  })
})

describe('账号页布局与可访问性 / 照样图的行', () => {
  it('账号页的登录和安全：「登录密码」一行，右边是次要样式的「修改密码」', async () => {
    open({ 'auth/session': [signedInAs({ passwordUpdatedAt: null })] })
    const region = await security()
    expect(within(region).getByText('登录密码')).toBeInTheDocument()
    const link = within(region).getByRole('link', { name: '修改密码' })
    expect(link).toHaveClass(form.secondaryButton!)
    expect(link).toHaveAccessibleDescription('注册后还没改过')
  })

  it('账号页的协议状态：「用户协议和隐私政策」一行，「注销账号」一行有标题', async () => {
    open()
    const region = await agreements()
    expect(within(region).getByText('用户协议和隐私政策')).toBeInTheDocument()
    expect(within(region).getByText('注销账号', { selector: 'p' })).toBeInTheDocument()
  })

  it('账号页修改昵称：「取消」在左、「保存」在右', async () => {
    open({ 'auth/session': [signedInAs({ nicknameRev: 0 })] })
    await userEvent.click(await screen.findByRole('button', { name: '修改昵称' }))
    const cancel = screen.getByRole('button', { name: '取消' })
    expect(cancel.compareDocumentPosition(screen.getByRole('button', { name: '保存' }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })
})

describe('账号页修改昵称 / 入口照样图', () => {
  it.each([
    ['小艾', '修改昵称'],
    [null, '设置昵称'],
  ])('账号页修改昵称：昵称 %s 时「%s」和「退出登录」是同一种按钮', async (nickname, name) => {
    open({ 'auth/session': [signedInAs({ nickname, nicknameRev: 0 })] })
    const edit = await screen.findByRole('button', { name })
    expect(edit).toHaveClass(form.secondaryButton!)
    expect(edit).not.toHaveClass(form.textButton!)
    expect((await signOut()).className).toBe(edit.className)
  })
})
