import { StrictMode } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { navigate } from '../../lib/navigate'
import { LoginPage } from '.'

const SECRETARY = 'https://mysecretary.curryxu.com/tasks?id=7'
const WITH_NEXT = `/login?next=${encodeURIComponent(SECRETARY)}`
const user = { id: '10001', email: 'alice@example.com', nickname: '小艾' }
const ANONYMOUS = { status: 200, body: { status: 'anonymous' } }
const ACTIVE = { status: 200, body: { status: 'active', user } }
const REFRESHED = { status: 200, body: { success: true } }
const WRONG = { status: 401, body: { statusCode: 401, message: '邮箱或密码错误' } }

type Answer = { status: number; body: unknown }
type Reply = Answer | 'pending' | Promise<Answer>

/** 按接口排好回复；用完后重复最后一个 */
function open(path: string, replies: Record<string, Reply[]>, language = 'zh-CN', strict = false) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  const fetch = vi.fn<typeof globalThis.fetch>((url) => {
    const queue = replies[String(url).replace('/api/auth/', '')] ?? []
    const reply = queue.length > 1 ? queue.shift() : queue[0]
    if (reply === undefined) return Promise.reject(new Error(`没有准备 ${String(url)} 的回复`))
    if (reply === 'pending') return new Promise(() => {})
    return Promise.resolve(reply).then(
      (answer) => new Response(JSON.stringify(answer.body), { status: answer.status }),
    )
  })
  vi.stubGlobal('fetch', fetch)
  const page = (
    <MemoryRouter initialEntries={[path]}>
      <I18nProvider>
        <SwitchLang to="en" />
        <LoginPage />
      </I18nProvider>
    </MemoryRouter>
  )
  render(strict ? <StrictMode>{page}</StrictMode> : page)
  return {
    fetch,
    /** 发给某个接口的请求体 */
    sent: (op: string) =>
      fetch.mock.calls
        .filter(([url]) => url === `/api/auth/${op}`)
        .map(([, init]) => (init?.body ? JSON.parse(String(init.body)) : null)),
  }
}

const signInButton = () => screen.findByRole('button', { name: '登录' })
async function fill(email: string, password: string) {
  await userEvent.type(await screen.findByLabelText('邮箱'), email)
  await userEvent.type(screen.getByLabelText('密码'), password)
}

let replace: ReturnType<typeof vi.spyOn>
let scrollIntoView: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  sessionStorage.clear()
  replace = vi.spyOn(navigate, 'replace').mockImplementation(() => {})
  scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('邮箱密码登录', () => {
  it('输入不合格不发请求：焦点本来就在邮箱框时按回车，错误在 alert 里', async () => {
    const { sent } = open('/login', { session: [ANONYMOUS] })
    await userEvent.type(await screen.findByLabelText('邮箱'), 'alice@{Enter}')

    expect(screen.getByLabelText('邮箱')).toHaveFocus()
    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toContain(
      '请输入正确的邮箱地址',
    )
    expect(sent('login')).toEqual([])
  })

  it('登录成功：邮箱去首尾空格、密码原样提交，然后跳到去向', async () => {
    const { sent } = open(WITH_NEXT, {
      session: [ANONYMOUS],
      login: [{ status: 200, body: { status: 'active' } }],
    })
    await fill('　alice@example.com　', ' abc12345 ')
    await userEvent.click(await signInButton())

    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    expect(sent('login')).toEqual([{ email: 'alice@example.com', password: ' abc12345 ' }])
  })

  it('没有 next 时登录成功回主页', async () => {
    open('/login', {
      session: [ANONYMOUS],
      login: [{ status: 200, body: { status: 'active' } }],
    })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    await waitFor(() => expect(replace.mock.calls).toEqual([['/']]))
  })

  it('输入不合格不发请求：提示在框下，焦点到第一个出错的框', async () => {
    const { sent } = open('/login', { session: [ANONYMOUS] })
    await userEvent.type(await screen.findByLabelText('邮箱'), 'alice@')
    await userEvent.click(await signInButton())

    expect(screen.getByLabelText('邮箱')).toHaveAccessibleDescription('请输入正确的邮箱地址')
    expect(screen.getByLabelText('密码')).toHaveAccessibleDescription('请输入密码')
    expect(screen.getByLabelText('邮箱')).toHaveFocus()

    await userEvent.type(screen.getByLabelText('邮箱'), 'example.com')
    expect(screen.getByLabelText('邮箱')).not.toHaveAttribute('aria-invalid')
    await userEvent.click(await signInButton())
    expect(screen.getByLabelText('密码')).toHaveFocus()
    expect(sent('login')).toEqual([])
  })

  it.each([
    ['连点两次按钮', async () => userEvent.dblClick(await signInButton())],
    ['连按两次回车', () => userEvent.type(screen.getByLabelText('密码'), '{Enter}{Enter}')],
  ])('连点只发一次：%s只有一个请求', async (_, submitTwice) => {
    const { sent } = open('/login', { session: [ANONYMOUS], login: ['pending'] })
    await fill('alice@example.com', 'abc12345')
    await submitTwice()
    expect(sent('login')).toHaveLength(1)
    expect(screen.getByRole('button', { name: '正在登录…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('需要重新确认协议时不跳转，换成确认页', async () => {
    open('/login', {
      session: [ANONYMOUS],
      login: [{ status: 200, body: { status: 'terms_required' } }],
    })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())

    expect(await screen.findByRole('heading', { name: '用户协议已更新' })).toBeInTheDocument()
    expect(screen.queryByLabelText('密码')).toBeNull()
    expect(replace).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })
})

describe('账号页面的外观与可访问性 / 登录页换画面后的焦点', () => {
  it('第一次打开不移动焦点', async () => {
    open('/login', { session: [ANONYMOUS] })
    await signInButton()
    expect(document.body).toHaveFocus()
  })

  it('点「重试」：焦点先到标题，换成表单后到新标题', async () => {
    let answer!: (response: Response) => void
    const { fetch } = open('/login', {
      session: [ACTIVE, 'pending'],
      refresh: [{ status: 500, body: {} }],
    })
    await screen.findByRole('alert')
    fetch.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    await userEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()

    await act(async () => answer(new Response(JSON.stringify(ANONYMOUS.body))))
    await signInButton()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('等待时用户已把焦点移到别处：不抢走', async () => {
    let answer!: (response: Response) => void
    const { fetch } = open('/login', {
      session: [ACTIVE, 'pending'],
      refresh: [{ status: 500, body: {} }],
    })
    await screen.findByRole('alert')
    fetch.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    await userEvent.click(screen.getByRole('button', { name: '重试' }))
    const elsewhere = document.body.appendChild(document.createElement('button'))
    elsewhere.focus()
    await act(async () => answer(new Response(JSON.stringify(ANONYMOUS.body))))
    await signInButton()
    expect(elsewhere).toHaveFocus()
    elsewhere.remove()
  })

  it('重试后再从后退缓存回来：不移动焦点', async () => {
    open('/login', {
      session: [ACTIVE, ANONYMOUS],
      refresh: [{ status: 500, body: {} }],
    })
    await userEvent.click(await screen.findByRole('button', { name: '重试' }))
    await signInButton()
    screen.getByRole('heading', { level: 1 }).blur()
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))
    await signInButton()
    expect(document.body).toHaveFocus()
  })
})

describe('失败提示在操作处可见', () => {
  it('提示紧挨按钮、保留输入；同一提示再次出现也会再滚动', async () => {
    const { sent } = open('/login', { session: [ANONYMOUS], login: [WRONG] })
    await fill('alice@example.com', 'wrong-one')
    await userEvent.click(await signInButton())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('邮箱或密码错误')
    expect(alert.nextElementSibling).toBe(await signInButton())
    expect(screen.getByLabelText('邮箱')).toHaveValue('alice@example.com')
    expect(screen.getByLabelText('密码')).toHaveValue('wrong-one')
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(scrollIntoView.mock.contexts[0]).toBe(alert.parentElement)

    await userEvent.click(await signInButton())
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(2))
    expect(sent('login')).toHaveLength(2)
  })

  it('服务端错误显示本页的提示，不显示接口给开发者看的文字', async () => {
    open('/login', {
      session: [ANONYMOUS],
      login: [{ status: 500, body: { statusCode: 500, message: 'boom' } }],
    })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('服务暂时不可用，请稍后重试')
    expect(screen.queryByText(/boom/)).toBeNull()
  })
})

describe('登录后的去向 / 切换页面时保留 next', () => {
  it('合法 next：提示需要登录，两个链接都带着它', async () => {
    open(WITH_NEXT, { session: [ANONYMOUS] })
    expect(await screen.findByText('需要登录后才能访问该页面')).toBeInTheDocument()
    const query = `?next=${encodeURIComponent(SECRETARY)}`
    expect(screen.getByRole('link', { name: '去注册' })).toHaveAttribute(
      'href',
      `/register${query}`,
    )
    expect(screen.getByRole('link', { name: '忘记密码？' })).toHaveAttribute(
      'href',
      `/forgot-password${query}`,
    )
  })

  it('不合法的 next 被忽略：没有提示，链接不带 next', async () => {
    open('/login?next=https%3A%2F%2Fevil.example%2F', { session: [ANONYMOUS] })
    expect(await screen.findByRole('link', { name: '去注册' })).toHaveAttribute('href', '/register')
    expect(screen.getByRole('link', { name: '忘记密码？' })).toHaveAttribute(
      'href',
      '/forgot-password',
    )
    expect(screen.queryByText('需要登录后才能访问该页面')).toBeNull()
  })
})

describe('已登录时不再要求输密码', () => {
  it('续期后直接跳到去向，不显示表单', async () => {
    const { sent } = open(WITH_NEXT, { session: [ACTIVE], refresh: [REFRESHED] })
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    expect(sent('refresh')).toHaveLength(1)
    expect(screen.queryByLabelText('密码')).toBeNull()
  })

  it('开发模式的重复挂载不会续期两次、跳两次', async () => {
    const { sent } = open(WITH_NEXT, { session: [ACTIVE], refresh: [REFRESHED] }, 'zh-CN', true)
    await waitFor(() => expect(replace).toHaveBeenCalled())
    await act(async () => {})
    expect(replace).toHaveBeenCalledTimes(1)
    expect(sent('session')).toHaveLength(1)
    expect(sent('refresh')).toHaveLength(1)
    expect(screen.queryByText('已登录')).toBeNull()
  })

  it('超过 1 秒未返回才显示「正在检查登录状态」', async () => {
    vi.useFakeTimers()
    open('/login', { session: ['pending'] })
    await act(() => vi.advanceTimersByTimeAsync(999))
    expect(screen.queryByRole('status')).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(screen.getByRole('status')).toHaveTextContent('正在检查登录状态')
    expect(screen.queryByLabelText('密码')).toBeNull()
  })

  it('带 reset=1：不查登录状态，只显示重置成功提示和表单，登录后仍去 next', async () => {
    const { sent } = open(`${WITH_NEXT}&reset=1`, {
      session: [ACTIVE],
      login: [{ status: 200, body: { status: 'active' } }],
    })
    expect(screen.getByRole('status')).toHaveTextContent('密码已重置，请用新密码登录')
    expect(screen.queryByText('需要登录后才能访问该页面')).toBeNull()
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    expect(sent('session')).toEqual([])
  })

  it('续期失败：显示服务不可用与「重试」，重试后可以跳转', async () => {
    open(WITH_NEXT, {
      session: [ACTIVE],
      refresh: [{ status: 500, body: {} }, REFRESHED],
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('服务暂时不可用，请稍后重试')
    expect(replace).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
  })
})

describe('登录不来回跳', () => {
  it('刚自动跳过同一去向：显示「已登录」和「继续前往」', async () => {
    sessionStorage.setItem('cx.autojump', JSON.stringify([[SECRETARY, Date.now()]]))
    open(WITH_NEXT, { session: [ACTIVE], refresh: [REFRESHED] })
    expect(await screen.findByRole('heading', { name: '已登录' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '继续前往' })).toHaveAttribute('href', SECRETARY)
    expect(replace).not.toHaveBeenCalled()
  })

  it('会话存储不可用时照常跳转', async () => {
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    open(WITH_NEXT, { session: [ACTIVE], refresh: [REFRESHED] })
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
  })

  it('从后退缓存回来：重新判断登录状态，按钮可再次提交', async () => {
    const { sent } = open('/login', {
      session: [ANONYMOUS],
      login: [{ status: 200, body: { status: 'active' } }],
    })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1))

    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: false }))
    expect(sent('session')).toHaveLength(1)
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))
    await fill('alice@example.com', 'abc12345')
    expect(sent('session')).toHaveLength(2)
    await userEvent.click(await signInButton())
    await waitFor(() => expect(sent('login')).toHaveLength(2))
  })

  it('从后退缓存回来且语言已在别处改过：用新语言的接口重新判断', async () => {
    const { fetch } = open('/login', { session: [ANONYMOUS] })
    await signInButton()
    sessionStorage.setItem('visitLang', 'en')
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))
    await screen.findByRole('button', { name: 'Sign in' })
    const languages = fetch.mock.calls.map(([, init]) =>
      new Headers(init?.headers).get('accept-language'),
    )
    expect(languages).toEqual(['zh-CN', 'en'])
  })

  it('重置密码后的登录页从后退缓存回来：按钮可再次提交，仍不查状态', async () => {
    const { sent } = open('/login?reset=1', { login: ['pending'] })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))
    expect(await signInButton()).not.toHaveAttribute('aria-disabled', 'true')
    expect(sent('session')).toEqual([])
  })
})

describe('页面语言跟随访客选择', () => {
  it('英文浏览器：标题与按钮为 Sign in，校验提示为英文', async () => {
    open('/login', { session: [ANONYMOUS] }, 'en-US')
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sign in')
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
      'Please enter a valid email address.',
    )
  })
})

describe('失败提示在操作处可见 / 登录页字段错误再次通知读屏', () => {
  const alertOf = (text: string) => screen.getAllByRole('alert').find((a) => a.textContent === text)

  it.each([
    ['邮箱', 'alice@', '请输入正确的邮箱地址'],
    ['密码', '', '请输入密码'],
  ])('焦点在%s框连续按两次回车：第二次的 alert 是新节点', async (label, value, text) => {
    open('/login', { session: [ANONYMOUS] })
    await userEvent.type(await screen.findByLabelText('邮箱'), value || 'alice@example.com')
    await userEvent.type(screen.getByLabelText(label), '{Enter}')
    const first = alertOf(text)
    expect(first).toBeDefined()

    await userEvent.keyboard('{Enter}')
    expect(alertOf(text)).toBeDefined()
    expect(alertOf(text)).not.toBe(first)
  })

  it('在别的框里打字：已有的 alert 还是原来的节点', async () => {
    open('/login', { session: [ANONYMOUS] })
    await userEvent.type(await screen.findByLabelText('邮箱'), '{Enter}')
    const first = alertOf('请输入密码')
    expect(first).toBeDefined()

    await userEvent.type(screen.getByLabelText('邮箱'), 'alice')
    expect(alertOf('请输入密码')).toBe(first)
  })
})

describe('页面语言跟随访客选择', () => {
  const switchToEnglish = () => userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
  const acceptLanguage = (fetch: ReturnType<typeof open>['fetch'], url: string) =>
    fetch.mock.calls
      .filter(([called]) => called === url)
      .map(([, init]) => new Headers(init?.headers).get('Accept-Language'))

  it('选择优先于浏览器：页面与登录请求头用所选语言', async () => {
    sessionStorage.setItem('visitLang', 'zh')
    const { fetch } = open('/login', { session: [ANONYMOUS], login: [WRONG] }, 'en-US')
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())

    expect(await screen.findByText('邮箱或密码错误')).toBeInTheDocument()
    expect(acceptLanguage(fetch, '/api/auth/login')).toEqual(['zh-CN'])
  })

  it('填到一半切换：已填内容保留，服务端提示消失，之后的请求头是 en', async () => {
    const { fetch } = open('/login', { session: [ANONYMOUS], login: [WRONG] })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    await screen.findByText('邮箱或密码错误')

    await switchToEnglish()

    expect(screen.queryByText('邮箱或密码错误')).toBeNull()
    expect(screen.getByLabelText('Email')).toHaveValue('alice@example.com')
    expect(screen.getByLabelText('Password')).toHaveValue('abc12345')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(acceptLanguage(fetch, '/api/auth/login')).toEqual(['zh-CN', 'en']))
  })

  it('登录后进到确认协议页再切换语言：停在确认页，不退回登录表单', async () => {
    open('/login', {
      session: [ANONYMOUS],
      login: [{ status: 200, body: { status: 'terms_required' } }],
    })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    await screen.findByRole('button', { name: '同意并继续' })

    await switchToEnglish()
    await act(() => new Promise((resolve) => setTimeout(resolve)))

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Terms updated')
    expect(screen.queryByLabelText('Email')).toBeNull()
  })

  it('请求途中切换语言：旧语言的提示不显示，按钮恢复可用', async () => {
    let reply: (answer: Answer) => void = () => {}
    const pending = new Promise<Answer>((resolve) => (reply = resolve))
    open('/login', { session: [ANONYMOUS], login: [pending] })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    await switchToEnglish()

    await act(async () => {
      reply(WRONG)
      await new Promise((resolve) => setTimeout(resolve))
    })

    expect(screen.queryByText('邮箱或密码错误')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: 'Sign in' })).not.toHaveAttribute('aria-disabled')
  })
})

const MFA_WITH_NEXT = `${WITH_NEXT}&mfa=1`
const signedInAs = (totpEnabled: boolean, mfa: boolean): Answer => ({
  status: 200,
  body: { status: 'active', user, totpEnabled, mfa },
})
const NEEDS_CODE: Answer = {
  status: 401,
  body: { statusCode: 401, message: '请输入两步验证码', mfaRequired: true },
}
const WRONG_CODE: Answer = {
  status: 401,
  body: { statusCode: 401, message: '验证码错误或已用过', mfaRequired: true },
}
const LOGGED_IN: Answer = { status: 200, body: { status: 'active' } }

/** 填邮箱密码提交，等到验证码框出现 */
async function reachCodeStep() {
  await fill('alice@example.com', 'abc12345')
  await userEvent.click(await signInButton())
  return screen.findByLabelText('验证码')
}

describe('登录时输入验证码', () => {
  it('两步登录：出现验证码框时不跳转、不提示错误，聚焦验证码框', async () => {
    const { sent } = open(WITH_NEXT, { session: [ANONYMOUS], login: [NEEDS_CODE] })
    const code = await reachCodeStep()

    expect(code).toHaveFocus()
    expect(code).toHaveAttribute('autocomplete', 'one-time-code')
    expect(code).toHaveAttribute('inputmode', 'numeric')
    expect(code).toHaveAccessibleDescription(/恢复码/)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('邮箱')).toHaveValue('alice@example.com')
    expect(screen.getByLabelText('密码')).toHaveValue('abc12345')
    expect(replace).not.toHaveBeenCalled()
    expect(sent('login')).toEqual([{ email: 'alice@example.com', password: 'abc12345' }])
  })

  it('两步登录：验证码这一步给出求助邮箱，之前没有；登录时输入验证码 / 验证码这一步的求助说明', async () => {
    open('/login', { session: [ANONYMOUS], login: [NEEDS_CODE] })
    await screen.findByLabelText('邮箱')
    expect(screen.queryByRole('link', { name: 'support@curryxu.com' })).toBeNull()

    await reachCodeStep()
    const link = screen.getByRole('link', { name: 'support@curryxu.com' })
    expect(link).toHaveAttribute('href', 'mailto:support@curryxu.com')
    expect(link.parentElement).toHaveTextContent(
      '验证器和恢复码都没有了？请发邮件到 support@curryxu.com。',
    )
    const toggle = screen.getByRole('button', { name: '改用恢复码' })
    expect(toggle.compareDocumentPosition(link)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('两步登录：带验证码再提交，按登录后的去向跳转', async () => {
    const { sent } = open(WITH_NEXT, { session: [ANONYMOUS], login: [NEEDS_CODE, LOGGED_IN] })
    await userEvent.type(await reachCodeStep(), '246810')
    await userEvent.click(await signInButton())

    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    expect(sent('login')[1]).toEqual({
      email: 'alice@example.com',
      password: 'abc12345',
      code: '246810',
    })
  })

  it('验证码错误：按钮旁提示原因，邮箱、密码保留，可重试', async () => {
    const { sent } = open('/login', { session: [ANONYMOUS], login: [NEEDS_CODE, WRONG_CODE] })
    await userEvent.type(await reachCodeStep(), '000000')
    await userEvent.click(await signInButton())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('验证码错误或已用过')
    expect(alert.nextElementSibling).toBe(await signInButton())
    expect(screen.getByLabelText('邮箱')).toHaveValue('alice@example.com')
    expect(screen.getByLabelText('密码')).toHaveValue('abc12345')
    await userEvent.click(await signInButton())
    await waitFor(() => expect(sent('login')).toHaveLength(3))
  })

  it('两步登录：验证码框空着提交给本地提示，不发请求', async () => {
    const { sent } = open('/login', { session: [ANONYMOUS], login: [NEEDS_CODE] })
    const code = await reachCodeStep()
    await userEvent.type(code, '   ')
    await userEvent.click(await signInButton())

    expect(code).toHaveAccessibleDescription(/请输入验证码/)
    expect(code).toHaveAttribute('aria-invalid', 'true')
    expect(code).toHaveFocus()
    expect(sent('login')).toHaveLength(1)
  })

  it.each(['邮箱', '密码'])('两步登录：改了%s，验证码框收起并清空', async (label) => {
    const { sent } = open('/login', { session: [ANONYMOUS], login: [NEEDS_CODE] })
    await userEvent.type(await reachCodeStep(), '246810')
    await userEvent.type(screen.getByLabelText(label), '1')
    expect(screen.queryByLabelText('验证码')).toBeNull()

    await userEvent.click(await signInButton())
    expect(await screen.findByLabelText('验证码')).toHaveValue('')
    expect(sent('login')[1]).not.toHaveProperty('code')
  })

  it('两步登录：改用恢复码切成文字键盘，可切回', async () => {
    open('/login', { session: [ANONYMOUS], login: [NEEDS_CODE] })
    const code = await reachCodeStep()
    await userEvent.click(screen.getByRole('button', { name: '改用恢复码' }))

    expect(code).toHaveAttribute('inputmode', 'text')
    expect(code).toHaveAttribute('autocapitalize', 'none')
    expect(code).toHaveAttribute('autocorrect', 'off')
    expect(code).toHaveAttribute('spellcheck', 'false')
    expect(code).toHaveFocus()

    await userEvent.click(screen.getByRole('button', { name: '改用验证器验证码' }))
    expect(code).toHaveAttribute('inputmode', 'numeric')
    expect(code).toHaveAttribute('autocomplete', 'one-time-code')
  })

  it('英文界面：标签、按钮和错误提示都是英文', async () => {
    const message = 'That code is wrong or already used'
    open(
      '/login',
      {
        session: [ANONYMOUS],
        login: [NEEDS_CODE, { status: 401, body: { message, mfaRequired: true } }],
      },
      'en-US',
    )
    await userEvent.type(await screen.findByLabelText('Email'), 'alice@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'abc12345')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    const code = await screen.findByLabelText('Verification code')
    expect(code).toHaveAccessibleDescription(/recovery code/)
    expect(screen.getByRole('button', { name: 'Use a recovery code' })).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'support@curryxu.com' }).parentElement,
    ).toHaveTextContent(
      'Lost both your authenticator and recovery codes? Email support@curryxu.com.',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(code).toHaveAccessibleDescription(/Enter the verification code/)

    await userEvent.type(code, '000000')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('两步登录：切换语言后已填内容和验证码框保留，服务端提示消失，不重发请求', async () => {
    const { sent } = open('/login', { session: [ANONYMOUS], login: [NEEDS_CODE, WRONG_CODE] })
    await userEvent.type(await reachCodeStep(), '000000')
    await userEvent.click(await signInButton())
    await screen.findByText('验证码错误或已用过')
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))

    expect(screen.queryByText('验证码错误或已用过')).toBeNull()
    expect(screen.getByLabelText('Email')).toHaveValue('alice@example.com')
    expect(screen.getByLabelText('Password')).toHaveValue('abc12345')
    expect(screen.getByLabelText('Verification code')).toHaveValue('000000')
    expect(sent('login')).toHaveLength(2)
    expect(sent('session')).toHaveLength(1)
  })

  it('两步登录：请求途中切换语言仍能出现验证码框', async () => {
    let reply: (answer: Answer) => void = () => {}
    const pending = new Promise<Answer>((resolve) => (reply = resolve))
    open('/login', { session: [ANONYMOUS], login: [pending] })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    await act(async () => reply(NEEDS_CODE))

    expect(await screen.findByLabelText('Verification code')).toHaveFocus()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('两步登录：从后退缓存回来，验证码步骤收起', async () => {
    open('/login', { session: [ANONYMOUS], login: [NEEDS_CODE] })
    await reachCodeStep()
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))
    await signInButton()
    expect(screen.queryByLabelText('验证码')).toBeNull()
    expect(screen.getByLabelText('密码')).toHaveValue('')
  })
})

describe('按要求重新做两步验证', () => {
  it('旧会话被要求验证：显示登录表单，带验证码登录后跳回', async () => {
    const { sent } = open(MFA_WITH_NEXT, {
      session: [signedInAs(true, false), signedInAs(true, true)],
      refresh: [REFRESHED],
      login: [NEEDS_CODE, LOGGED_IN],
    })
    await userEvent.type(await reachCodeStep(), '246810')
    expect(sent('refresh')).toEqual([])
    await userEvent.click(await signInButton())

    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    expect(sent('session')).toHaveLength(2)
  })

  it('旧会话被要求验证：刚自动跳过同一去向，登录后仍直接跳', async () => {
    sessionStorage.setItem('cx.autojump', JSON.stringify([[SECRETARY, Date.now()]]))
    open(MFA_WITH_NEXT, {
      session: [signedInAs(true, false), signedInAs(true, true)],
      refresh: [REFRESHED],
      login: [LOGGED_IN],
    })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
  })

  it('已通过：续期后直接跳到去向', async () => {
    const { sent } = open(MFA_WITH_NEXT, {
      session: [signedInAs(true, true)],
      refresh: [REFRESHED],
    })
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    expect(sent('refresh')).toHaveLength(1)
    expect(screen.queryByLabelText('密码')).toBeNull()
  })

  it('账号未开启：停在本页显示提示和「账号」链接，切换语言不重新查', async () => {
    const { sent } = open(MFA_WITH_NEXT, { session: [signedInAs(false, false)] })
    expect(await screen.findByRole('heading', { name: '需要先开启两步验证' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '账号' })).toHaveAttribute('href', '/account')
    expect(screen.queryByLabelText('密码')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/account')
    expect(sent('session')).toHaveLength(1)
    expect(sent('refresh')).toEqual([])
    expect(replace).not.toHaveBeenCalled()
  })

  it('账号未开启：未登录时用表单登录成功后也停在提示上', async () => {
    open(MFA_WITH_NEXT, {
      session: [ANONYMOUS, signedInAs(false, false)],
      login: [LOGGED_IN],
    })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    const heading = await screen.findByRole('heading', { name: '需要先开启两步验证' })
    expect(heading).toHaveFocus()
    expect(replace).not.toHaveBeenCalled()
  })

  it('账号未开启：确认协议之后不直接跳，停在提示上', async () => {
    const terms: Answer = { status: 200, body: { status: 'terms_required', user } }
    const version: Answer = { status: 200, body: { termsVersion: 'v1', privacyVersion: 'v1' } }
    open(MFA_WITH_NEXT, {
      session: [terms, signedInAs(false, false)],
      '/api/legal/version': [version],
      'terms/agree': [REFRESHED],
    })
    await userEvent.click(await screen.findByRole('button', { name: '同意并继续' }))
    expect(await screen.findByRole('heading', { name: '需要先开启两步验证' })).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })

  it('旧会话被要求验证：带 reset=1 时登录后也重新判断', async () => {
    const { sent } = open(`${MFA_WITH_NEXT}&reset=1`, {
      session: [signedInAs(false, false)],
      login: [LOGGED_IN],
    })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    expect(await screen.findByRole('heading', { name: '需要先开启两步验证' })).toBeInTheDocument()
    expect(sent('session')).toHaveLength(1)
    expect(replace).not.toHaveBeenCalled()
  })

  it('旧会话被要求验证：登录后状态查不到时给出重试，不退回空表单', async () => {
    open(MFA_WITH_NEXT, {
      session: [signedInAs(true, false), { status: 500, body: {} }],
      login: [LOGGED_IN],
    })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    expect(await screen.findByRole('button', { name: '重试' })).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })
})

describe('登录时输入验证码 / 请求途中改了邮箱或密码', () => {
  function deferred() {
    let reply: (answer: Answer) => void = () => {}
    const pending = new Promise<Answer>((resolve) => (reply = resolve))
    const answer = (value: Answer) =>
      act(async () => {
        reply(value)
        await new Promise((resolve) => setTimeout(resolve))
      })
    return { pending, answer }
  }

  it('两步登录：第一次提交的回复过期，不出现验证码框、不抢焦点', async () => {
    const { pending, answer } = deferred()
    open('/login', { session: [ANONYMOUS], login: [pending] })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())
    await userEvent.type(screen.getByLabelText('密码'), '1')
    await answer(NEEDS_CODE)

    expect(screen.queryByLabelText('验证码')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('密码')).toHaveFocus()
    expect(await signInButton()).not.toHaveAttribute('aria-disabled')
  })

  it('验证码错误：回复到之前改了邮箱，不重新出现验证码框和提示', async () => {
    const { pending, answer } = deferred()
    const { sent } = open('/login', { session: [ANONYMOUS], login: [NEEDS_CODE, pending] })
    await userEvent.type(await reachCodeStep(), '000000')
    await userEvent.click(await signInButton())
    await userEvent.type(screen.getByLabelText('邮箱'), 'm')
    await answer(WRONG_CODE)

    expect(screen.queryByLabelText('验证码')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('邮箱')).toHaveFocus()
    await userEvent.click(await signInButton())
    await waitFor(() => expect(sent('login')).toHaveLength(3))
    expect(sent('login')[2]).not.toHaveProperty('code')
  })
})

describe('按要求重新做两步验证 / 登录后重试', () => {
  it('旧会话被要求验证：重试仍算刚登录过，查不到不退回表单，查到后直接跳', async () => {
    sessionStorage.setItem('cx.autojump', JSON.stringify([[SECRETARY, Date.now()]]))
    const down: Answer = { status: 500, body: {} }
    open(MFA_WITH_NEXT, {
      session: [signedInAs(true, false), down, down, signedInAs(true, true)],
      refresh: [REFRESHED],
      login: [LOGGED_IN],
    })
    await fill('alice@example.com', 'abc12345')
    await userEvent.click(await signInButton())

    await userEvent.click(await screen.findByRole('button', { name: '重试' }))
    await userEvent.click(await screen.findByRole('button', { name: '重试' }))
    expect(screen.queryByLabelText('密码')).toBeNull()
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
  })
})
