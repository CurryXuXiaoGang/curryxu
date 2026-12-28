import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountPage } from '../features/account'
import { LoginPage } from '../features/sign-in'
import { I18nProvider } from '../lib/i18n'
import { navigate } from '../lib/navigate'
import { Shell } from './Shell'

const account = (language?: unknown, status = 'active') => ({
  status,
  user: { id: '1', email: 'alice@example.com', nickname: '小艾', language },
  mfa: false,
})
const guest = { status: 'anonymous' }

const flush = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))

/** 浏览器首选中文；每次查询挂起，由用例决定何时答复 */
function open({ strict = false } = {}) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  const answers: ((response: Response) => void)[] = []
  const fetch = vi.fn<typeof globalThis.fetch>(
    () => new Promise<Response>((resolve) => answers.push(resolve)),
  )
  vi.stubGlobal('fetch', fetch)
  const app = (
    <I18nProvider>
      <Shell>
        <input aria-label="邮箱" />
      </Shell>
    </I18nProvider>
  )
  render(strict ? <StrictMode>{app}</StrictMode> : app)
  const answer = async (body: unknown, status = 200, index = 0) => {
    answers[index]!(new Response(JSON.stringify(body), { status }))
    await flush()
  }
  /** 发出过的保存请求的体 */
  const saves = () =>
    fetch.mock.calls.filter(([url]) => url === '/api/auth/language').map(([, init]) => init?.body)
  return { fetch, answer, saves, queries: () => answers.length }
}

const lang = () => document.documentElement.lang
const click = (name: string) =>
  fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name }))
const restore = () =>
  act(() => {
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  })

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('打开页面时账号语言的取得', () => {
  it('打开页面时账号语言的取得 / 老用户打开不闪', async () => {
    localStorage.setItem('accountLang', 'en')
    const { fetch, answer } = open()
    expect(lang()).toBe('en')
    await answer(account('en'))
    expect(lang()).toBe('en')
    expect(localStorage.getItem('accountLang')).toBe('en')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('打开页面时账号语言的取得 / 会话已失效', async () => {
    localStorage.setItem('accountLang', 'en')
    const { answer } = open()
    await answer(guest)
    expect(lang()).toBe('zh-CN')
    expect(localStorage.getItem('accountLang')).toBeNull()
  })

  it('打开页面时账号语言的取得 / 登录服务连不上', async () => {
    localStorage.setItem('accountLang', 'en')
    const { answer } = open()
    await answer({}, 500)
    expect(lang()).toBe('en')
    expect(localStorage.getItem('accountLang')).toBe('en')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([
    ['旧登录服务没有账号语言', undefined],
    ['不认识的值', 'fr'],
    ['不是字符串', 1],
  ])('打开页面时账号语言的取得 / %s', async (_, language) => {
    localStorage.setItem('accountLang', 'en')
    const { answer } = open()
    await answer(account(language))
    expect(lang()).toBe('zh-CN')
    expect(localStorage.getItem('accountLang')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('打开页面时账号语言的取得 / 填到一半语言变了', async () => {
    const { answer } = open()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a@b.c' } })
    await answer(account('en'))
    expect(lang()).toBe('en')
    expect(screen.getByRole('textbox')).toHaveValue('a@b.c')
    expect(localStorage.getItem('accountLang')).toBe('en')
  })

  it('打开页面时账号语言的取得：StrictMode 下只查一次，答复照用', async () => {
    const { fetch, answer } = open({ strict: true })
    await answer(account('en'))
    expect(lang()).toBe('en')
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

describe('登录后的语言跟着账号走', () => {
  it('登录后的语言跟着账号走 / 登录了但没改过', async () => {
    sessionStorage.setItem('visitLang', 'en')
    const { answer } = open()
    await answer(account())
    expect(lang()).toBe('en')
    expect(sessionStorage.getItem('visitLang')).toBe('en')
    expect(localStorage.getItem('accountLang')).toBeNull()
  })

  it('登录后的语言跟着账号走 / 账号里的选择盖过登录前点的', async () => {
    sessionStorage.setItem('visitLang', 'en')
    const { answer } = open()
    await answer(account('zh'))
    expect(lang()).toBe('zh-CN')
    expect(sessionStorage.getItem('visitLang')).toBeNull()
    expect(localStorage.getItem('accountLang')).toBe('zh')
  })

  it.each([
    ['这次访问点过的优先', 'en', 'en'],
    ['没点过用账号里的', null, 'zh-CN'],
  ])('登录后的语言跟着账号走 / 没同意新协议时点的：%s', async (_, visit, expected) => {
    if (visit) sessionStorage.setItem('visitLang', visit)
    const { answer } = open()
    await answer(account('zh', 'terms_required'))
    expect(lang()).toBe(expected)
    expect(sessionStorage.getItem('visitLang')).toBe(visit)
    expect(localStorage.getItem('accountLang')).toBe('zh')
  })
})

describe('答复前点过语言', () => {
  it.each([
    ['未登录', guest],
    ['账号语言是中文', account('zh')],
    ['没同意新协议', account('zh', 'terms_required')],
  ])('切换不等待也不报错 / 存储禁用时答复不换回：%s', async (_, body) => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('denied', 'SecurityError')
      })
    }
    const { answer } = open()
    click('English')
    await answer(body)
    expect(lang()).toBe('en')
  })
})

describe('点语言切换时记到账号', () => {
  it('切换不等待也不报错 / 答复前就点了', async () => {
    const { answer, saves } = open()
    click('English')
    expect(lang()).toBe('en')
    expect(saves()).toEqual([])
    await answer(account('zh'))
    expect(lang()).toBe('en')
    expect(saves()).toEqual(['{"language":"en"}'])
    expect(localStorage.getItem('accountLang')).toBe('en')
    expect(sessionStorage.getItem('visitLang')).toBeNull()
  })

  it('切换不等待也不报错 / 答复前点两次：只记最后一次', async () => {
    const { answer, saves } = open()
    click('English')
    click('中文')
    await answer(account('en'))
    expect(lang()).toBe('zh-CN')
    expect(saves()).toEqual(['{"language":"zh"}'])
    expect(localStorage.getItem('accountLang')).toBe('zh')
    expect(sessionStorage.getItem('visitLang')).toBeNull()
  })

  it('切换不等待也不报错 / 保存失败', async () => {
    const first = open()
    await first.answer(account('zh'))
    click('English')
    await first.answer({}, 500, 1)
    expect(lang()).toBe('en')
    expect(screen.queryByRole('alert')).toBeNull()

    cleanup()
    const reloaded = open()
    await reloaded.answer(account('zh'))
    expect(lang()).toBe('zh-CN')
  })

  it('登录后的语言跟着账号走 / 换设备：点了马上保存', async () => {
    // 上次访问留下的选择，登录状态下的点击要把它删掉
    sessionStorage.setItem('visitLang', 'zh')
    const { answer, saves } = open()
    await answer(account())
    click('English')
    expect(saves()).toEqual(['{"language":"en"}'])
    expect(localStorage.getItem('accountLang')).toBe('en')
    expect(sessionStorage.getItem('visitLang')).toBeNull()
  })

  it.each([
    ['未登录', guest, 200, null],
    ['没同意新协议', account('zh', 'terms_required'), 200, 'zh'],
    ['查询失败', {}, 500, null],
  ])('登录后的语言跟着账号走：%s时点的不记到账号', async (_, body, status, stored) => {
    const { answer, saves } = open()
    await answer(body, status)
    click('English')
    expect(lang()).toBe('en')
    expect(saves()).toEqual([])
    expect(sessionStorage.getItem('visitLang')).toBe('en')
    expect(localStorage.getItem('accountLang')).toBe(stored)
  })

  it('登录后的语言跟着账号走 / 没同意新协议时点的：答复前点的也只管这次访问', async () => {
    const { answer, saves } = open()
    click('English')
    await answer(account('zh', 'terms_required'))
    expect(lang()).toBe('en')
    expect(saves()).toEqual([])
    expect(sessionStorage.getItem('visitLang')).toBe('en')
    expect(localStorage.getItem('accountLang')).toBe('zh')
  })
})

describe('从后退缓存回来', () => {
  async function openAnswered(body: unknown) {
    const opened = open()
    await opened.answer(body)
    return opened
  }

  it('打开页面时账号语言的取得：恢复时查询失败，语言不变', async () => {
    const { answer } = await openAnswered(account('en'))
    restore()
    await answer({}, 500, 1)
    expect(lang()).toBe('en')
    expect(localStorage.getItem('accountLang')).toBe('en')
  })

  it('打开页面时账号语言的取得：没有访问选择时用别的页面记下的账号语言', async () => {
    const { answer } = await openAnswered(guest)
    localStorage.setItem('accountLang', 'en')
    restore()
    expect(lang()).toBe('en')
    await answer(account('en'), 200, 1)
    expect(lang()).toBe('en')
  })

  it('语言选择：别的页面里点的，恢复后的答复不换回', async () => {
    const { answer } = await openAnswered(guest)
    sessionStorage.setItem('visitLang', 'en')
    restore()
    await answer(guest, 200, 1)
    expect(lang()).toBe('en')
  })

  it('语言选择：别的页面里删掉的访问选择，恢复后的答复不再用', async () => {
    sessionStorage.setItem('visitLang', 'en')
    const { answer } = await openAnswered(guest)
    sessionStorage.removeItem('visitLang')
    restore()
    await answer(guest, 200, 1)
    expect(lang()).toBe('zh-CN')
  })

  it('语言选择：存储禁用时恢复后仍是点过的语言', async () => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('denied', 'SecurityError')
      })
    }
    const { answer } = await openAnswered(guest)
    click('English')
    restore()
    await answer(guest, 200, 1)
    expect(lang()).toBe('en')
  })
})

type Replies = Record<string, [body: unknown, status?: number]>

/** 连页眉渲染一个页面。会话查询挂起、按发出顺序答复（页眉先于正文）；其他接口直接回 */
function openPage(path: string, replies: Replies = {}) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  vi.spyOn(navigate, 'replace').mockImplementation(() => {})
  const sessions: ((response: Response) => void)[] = []
  const all: Replies = {
    'legal/version': [{ termsVersion: '2026-12-25', privacyVersion: '2026-12-25' }],
    'auth/terms/agree': [{ success: true }],
    'auth/refresh': [{ success: true }],
    'auth/logout': [{ success: true }],
    'auth/account/delete': [{ success: true }],
    'auth/language': [{ language: 'en' }],
    'auth/totp': [{ enabled: false, recoveryCodesLeft: 0 }],
    ...replies,
  }
  const fetch = vi.fn<typeof globalThis.fetch>((url) => {
    const op = String(url).replace('/api/', '')
    if (op === 'auth/session') return new Promise<Response>((resolve) => sessions.push(resolve))
    const reply = all[op]
    if (!reply) return Promise.reject(new Error(`没有准备 ${op} 的回复`))
    return Promise.resolve(new Response(JSON.stringify(reply[0]), { status: reply[1] ?? 200 }))
  })
  vi.stubGlobal('fetch', fetch)
  render(
    <MemoryRouter initialEntries={[path]}>
      <I18nProvider>
        <Shell>{path.startsWith('/account') ? <AccountPage /> : <LoginPage />}</Shell>
      </I18nProvider>
    </MemoryRouter>,
  )
  const answer = async (index: number, body: unknown, status = 200) => {
    sessions[index]!(new Response(JSON.stringify(body), { status }))
    await flush()
  }
  return {
    answer,
    queries: () => sessions.length,
    sent: (op: string) => fetch.mock.calls.filter(([url]) => url === `/api/${op}`).length,
  }
}

const headerLink = (name: string) =>
  within(screen.getByRole('banner')).queryByRole('link', { name })
const press = async (name: string) => {
  fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name }))
  await flush()
}
async function submitLogin() {
  fireEvent.change(screen.getByLabelText('邮箱'), { target: { value: 'alice@example.com' } })
  fireEvent.change(screen.getByLabelText('密码'), { target: { value: 'passw0rd-long' } })
  await press('登录')
}
const termsRequired = account('en', 'terms_required')
/** 页眉和登录页打开时的两次查询都按同一个答复 */
async function openLogin(body: unknown, path = '/login', replies?: Replies) {
  const opened = openPage(path, replies)
  await opened.answer(0, body)
  await opened.answer(1, body)
  return opened
}

describe('页面内登录状态变化时页眉跟上', () => {
  it('页面内登录状态变化时页眉跟上 / 登录后要确认协议', async () => {
    const { answer, queries } = await openLogin(guest, '/login', {
      'auth/login': [{ status: 'terms_required' }],
    })
    await submitLogin()
    expect(queries()).toBe(3)
    await answer(2, termsRequired)
    expect(headerLink('Account')).toBeInTheDocument()
    expect(lang()).toBe('en')
  })

  it('页面内登录状态变化时页眉跟上 / 在确认页退出', async () => {
    const { answer, queries } = await openLogin(termsRequired)
    expect(lang()).toBe('en')
    await press('Sign out')
    expect(localStorage.getItem('accountLang')).toBeNull()
    expect(queries()).toBe(3)
    await answer(2, guest)
    expect(headerLink('登录')).toBeInTheDocument()
    expect(lang()).toBe('zh-CN')
    expect(localStorage.getItem('accountLang')).toBeNull()
  })

  it.each([
    {
      name: '确认页同意时发现 401',
      path: '/login',
      before: termsRequired,
      replies: { 'auth/terms/agree': [{}, 401] } as Replies,
      act: () => press('Agree and continue'),
      after: guest,
      link: '登录',
    },
    {
      name: 'mfa=1 登录成功',
      path: '/login?mfa=1',
      before: guest,
      replies: { 'auth/login': [{ status: 'active' }] } as Replies,
      act: submitLogin,
      after: { ...account('en'), mfa: true },
      link: 'Account',
    },
    {
      name: 'mfa=1 同意协议成功',
      path: '/login?mfa=1',
      before: termsRequired,
      replies: {} as Replies,
      act: () => press('Agree and continue'),
      after: { ...account('zh'), mfa: true },
      link: '账号',
    },
  ])('页面内登录状态变化时页眉跟上：$name', async (row) => {
    const { answer, queries } = await openLogin(row.before, row.path, row.replies)
    await row.act()
    // 页眉一次；mfa=1 时登录页自己还要再查一次
    expect(queries()).toBe(row.path === '/login' ? 3 : 4)
    await answer(2, row.after)
    expect(headerLink(row.link)).toBeInTheDocument()
  })

  it('页面内登录状态变化时页眉跟上：打开登录页时发现会话已失效', async () => {
    const { answer, queries } = openPage('/login', { 'auth/refresh': [{}, 401] })
    await answer(0, account('en'))
    await answer(1, account('en'))
    await answer(2, guest)
    expect(queries()).toBe(4)
    await answer(3, guest)
    expect(headerLink('登录')).toBeInTheDocument()
    expect(localStorage.getItem('accountLang')).toBeNull()
  })

  it('页面内登录状态变化时页眉跟上：旧查询后到，按后一次', async () => {
    const { answer, queries } = open()
    await answer(guest)
    const notify = () =>
      act(() => {
        window.dispatchEvent(new Event('cx:session-changed'))
      })
    notify()
    notify()
    expect(queries()).toBe(3)
    await answer(account('en'), 200, 2)
    await answer(account('zh'), 200, 1)
    expect(lang()).toBe('en')
    expect(headerLink('Account')).toBeInTheDocument()
    expect(localStorage.getItem('accountLang')).toBe('en')
  })
})

describe('登录请求发出后才返回的旧查询', () => {
  it.each([
    ['未登录', guest],
    ['别的账号语言', account('zh')],
  ])('页面内登录状态变化时页眉跟上：旧答复（%s）不算数', async (_, stale) => {
    localStorage.setItem('accountLang', 'en')
    const { answer } = openPage('/login', { 'auth/login': [{ status: 'terms_required' }] })
    await answer(1, guest)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alice@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'passw0rd-long' } })
    // 提交后旧答复先到，登录回复后到
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Sign in' }))
    await answer(0, stale)
    expect(lang()).toBe('en')
    expect(localStorage.getItem('accountLang')).toBe('en')
    expect(headerLink('Account')).toBeNull()
    await answer(2, termsRequired)
    expect(headerLink('Account')).toBeInTheDocument()
    expect(lang()).toBe('en')
  })

  it('页面内登录状态变化时页眉跟上：登录失败不重查，旧答复不算数，1 秒后仍显示「登录」', async () => {
    const { answer, queries, sent } = openPage('/login', { 'auth/login': [{}, 401] })
    await answer(1, guest)
    await submitLogin()
    await answer(0, account('en'))
    expect(queries()).toBe(2)
    expect(sent('auth/login')).toBe(1)
    expect(lang()).toBe('zh-CN')
    await waitFor(() => expect(headerLink('登录')).toBeVisible(), { timeout: 2000 })
    expect(headerLink('账号')).toBeNull()
  })
})

describe('账号页重试', () => {
  it('页面内登录状态变化时页眉跟上：账号页重试成功后页眉按新答复', async () => {
    const { answer, queries } = openPage('/account')
    await answer(0, {}, 500)
    await answer(1, {}, 500)
    await press('重试')
    expect(queries()).toBe(3)
    await answer(2, account('en'))
    expect(queries()).toBe(4)
    await answer(3, account('en'))
    expect(headerLink('Account')).toBeInTheDocument()
    expect(lang()).toBe('en')
  })
})

describe('打开页面时账号语言的取得：退出或注销成功后立即忘掉', () => {
  const leave = {
    退出: () => press('退出登录'),
    注销: async () => {
      await press('注销账号')
      await press('确认注销')
    },
  }

  it.each(['退出', '注销'] as const)('%s后页眉旧答复才到，不写回', async (action) => {
    localStorage.setItem('accountLang', 'zh')
    const { answer } = openPage('/account')
    await answer(1, account('zh'))
    await leave[action]()
    expect(navigate.replace).toHaveBeenCalledTimes(1)
    await answer(0, account('en'))
    expect(localStorage.getItem('accountLang')).toBeNull()
    expect(lang()).toBe('zh-CN')
  })

  it.each(['退出', '注销'] as const)('%s后点语言切换，不写回也不保存', async (action) => {
    const { answer, sent } = openPage('/account')
    await answer(0, account('zh'))
    await answer(1, account('zh'))
    await leave[action]()
    click('English')
    expect(localStorage.getItem('accountLang')).toBeNull()
    expect(sent('auth/language')).toBe(0)
  })

  it('确认页退出后页眉旧答复才到，不写回', async () => {
    const { answer } = openPage('/login')
    await answer(1, termsRequired)
    await press('退出登录')
    await answer(0, termsRequired)
    expect(localStorage.getItem('accountLang')).toBeNull()
    expect(lang()).toBe('zh-CN')
  })
})

describe('查不到登录状态时点的语言', () => {
  /** 页眉和页面的查询都失败后点「English」 */
  async function clickUnanswered(path: string) {
    const opened = openPage(path)
    await opened.answer(0, {}, 500)
    await opened.answer(1, {}, 500)
    click('English')
    return opened
  }

  it('切换不等待也不报错：重试查到已登录，保持点的语言并记到账号一次', async () => {
    const { answer, sent } = await clickUnanswered('/account')
    await press('Try again')
    await answer(2, account('zh'))
    await answer(3, account('zh'))
    expect(lang()).toBe('en')
    expect(sent('auth/language')).toBe(1)
    expect(localStorage.getItem('accountLang')).toBe('en')
    expect(sessionStorage.getItem('visitLang')).toBeNull()
  })

  it('切换不等待也不报错：从后退缓存回来查到已登录，记到账号', async () => {
    const { answer, saves } = open()
    await answer({}, 500)
    click('English')
    restore()
    await answer(account('zh'), 200, 1)
    expect(lang()).toBe('en')
    expect(saves()).toEqual(['{"language":"en"}'])
  })

  it('切换不等待也不报错：点的选择已被别的页面删掉，回来后不保存', async () => {
    const { answer, saves } = open()
    await answer({}, 500)
    click('English')
    sessionStorage.removeItem('visitLang')
    restore()
    await answer(account('zh'), 200, 1)
    expect(lang()).toBe('zh-CN')
    expect(saves()).toEqual([])
  })

  it('登录后的语言跟着账号走：登录前点的，登录后不记到账号', async () => {
    const { answer, sent } = openPage('/login', { 'auth/login': [{ status: 'terms_required' }] })
    await answer(0, {}, 500)
    await answer(1, guest)
    click('English')
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alice@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'passw0rd-long' } })
    await press('Sign in')
    await answer(2, account('zh'))
    expect(sent('auth/language')).toBe(0)
    expect(lang()).toBe('zh-CN')
  })

  it('登录后的语言跟着账号走：退出前点的，不记到之后登录的账号', async () => {
    const { answer, sent } = openPage('/account')
    await answer(0, {}, 500)
    await answer(1, account('zh'))
    click('English')
    await press('Sign out')
    act(() => {
      window.dispatchEvent(new Event('cx:session-changed'))
    })
    await answer(2, account('zh'))
    expect(sent('auth/language')).toBe(0)
    expect(lang()).toBe('zh-CN')
  })
})
