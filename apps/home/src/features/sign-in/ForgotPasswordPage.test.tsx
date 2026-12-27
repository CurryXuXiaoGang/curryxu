import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { navigate } from '../../lib/navigate'
import { ForgotPasswordPage } from '.'

const BLOG = 'https://blog.curryxu.com/'
const NEXT = `?next=${encodeURIComponent(BLOG)}`
const SENT = '如果该邮箱已注册，验证码已发送，请查收邮件（可能在垃圾邮件里）'

type Answer = { status: number; body: unknown }
type Reply = Answer | 'pending' | Promise<Answer>
const ok = (body: unknown = { success: true }): Answer => ({ status: 200, body })
const error = (status: number, message: string, retryAfterSeconds?: number): Answer => ({
  status,
  body: { statusCode: status, message, retryAfterSeconds },
})

/** 每个接口按顺序回复，用完后重复最后一个 */
function open(replies: Record<string, Reply[]> = {}, { language = 'zh-CN', search = NEXT } = {}) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  const all: Record<string, Reply[]> = {
    'auth/email/send-code': [ok({ resendAfterSeconds: 60 })],
    'auth/password/reset': [ok()],
    ...replies,
  }
  const fetch = vi.fn<typeof globalThis.fetch>((url) => {
    const queue = all[String(url).replace('/api/', '')] ?? []
    const reply = queue.length > 1 ? queue.shift() : queue[0]
    if (reply === undefined) return Promise.reject(new Error(`没有准备 ${String(url)} 的回复`))
    if (reply === 'pending') return new Promise(() => {})
    return Promise.resolve(reply).then(
      (answer) => new Response(JSON.stringify(answer.body), { status: answer.status }),
    )
  })
  vi.stubGlobal('fetch', fetch)
  render(
    <MemoryRouter initialEntries={[`/forgot-password${search}`]}>
      <I18nProvider>
        <SwitchLang to="en" />
        <ForgotPasswordPage />
      </I18nProvider>
    </MemoryRouter>,
  )
  return {
    fetch,
    /** 发给某个接口的请求体 */
    sent: (op: string) =>
      fetch.mock.calls
        .filter(([url]) => url === `/api/${op}`)
        .map(([, init]) => JSON.parse(String(init?.body)) as unknown),
  }
}

/** 由测试决定何时到达的回复 */
function later() {
  let settle!: (answer: Answer) => void
  const reply = new Promise<Answer>((resolve) => (settle = resolve))
  const arrive = (answer: Answer) =>
    act(async () => {
      settle(answer)
      await new Promise((resolve) => setTimeout(resolve))
    })
  return { reply, arrive }
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const codeButton = () => screen.getByRole('button', { name: '获取验证码' })
const submitButton = () => screen.getByRole('button', { name: '重置密码' })

function fill({ email = 'alice@example.com', code = '　123456 ', password = 'abc12345' } = {}) {
  type('邮箱', email)
  type('验证码', code)
  type('新密码', password)
}
function expectInputsKept() {
  expect(screen.getByLabelText('邮箱')).toHaveValue('alice@example.com')
  expect(screen.getByLabelText('验证码')).toHaveValue('　123456 ')
  expect(screen.getByLabelText('新密码')).toHaveValue('abc12345')
}

let replace: ReturnType<typeof vi.spyOn>
let scrollIntoView: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  replace = vi.spyOn(navigate, 'replace').mockImplementation(() => {})
  scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('已登录时不再要求输密码 / 已登录时打开找回密码页', () => {
  it('不查登录状态，直接显示表单，不跳转', async () => {
    const { fetch } = open()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('重置密码')
    expect(screen.getByLabelText('邮箱')).toHaveAttribute('autocomplete', 'email')
    expect(screen.getByLabelText('验证码')).toHaveAttribute('autocomplete', 'one-time-code')
    expect(screen.getByLabelText('新密码')).toHaveAttribute('autocomplete', 'new-password')
    await act(() => new Promise((resolve) => setTimeout(resolve)))
    expect(fetch).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()
  })
})

describe('验证码前后的空白被去掉 / 重置页', () => {
  it('从邮件复制带空格：请求里是 123456，邮箱去空格、新密码原样', async () => {
    const { sent } = open()
    fill({ email: ' alice@example.com ', password: ' abc12345 ' })
    await userEvent.click(submitButton())
    expect(sent('auth/password/reset')).toEqual([
      { email: 'alice@example.com', code: '123456', newPassword: ' abc12345 ' },
    ])
  })

  it('中间有空格：验证码框下提示并获焦，不发请求；改了就消失', async () => {
    const { fetch } = open()
    fill({ code: '123 456' })
    await userEvent.click(submitButton())
    expect(screen.getByLabelText('验证码')).toHaveAccessibleDescription(
      '请输入邮箱收到的 6 位验证码',
    )
    expect(screen.getByLabelText('验证码')).toHaveFocus()
    expect(fetch).not.toHaveBeenCalled()
    type('验证码', '123456')
    expect(screen.getByLabelText('验证码')).not.toHaveAttribute('aria-invalid')
  })

  it.each([
    ['邮箱', { email: 'alice@' }, '请输入正确的邮箱地址'],
    ['新密码', { password: 'abc1234' }, '密码至少需要 8 位'],
  ])('用验证码重置密码：%s不合格，提示在框下，不发请求', async (label, values, message) => {
    const { fetch } = open()
    fill(values)
    await userEvent.click(submitButton())
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message)
    expect(screen.getByLabelText(label)).toHaveFocus()
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('发送邮箱验证码 / 发送成功后倒计时', () => {
  it('按钮下方提示，60 秒后重发，再点不发请求', async () => {
    const { sent } = open()
    type('邮箱', ' alice@example.com ')
    // 读屏只念已经在页面上的区域里新出现的文字
    const notice = screen.getByRole('status')
    expect(notice).toBeEmptyDOMElement()
    await userEvent.click(codeButton())
    const button = await screen.findByRole('button', { name: '60 秒后重发' })
    expect(screen.getByRole('status')).toBe(notice)
    expect(notice).toHaveTextContent(SENT)
    expect(button.compareDocumentPosition(notice)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(button).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(button)
    expect(sent('auth/email/send-code')).toEqual([
      { email: 'alice@example.com', purpose: 'reset_password' },
    ])
  })

  it('连点只发一次：获取验证码', async () => {
    const { sent } = open({ 'auth/email/send-code': ['pending'] })
    fill()
    await userEvent.dblClick(codeButton())
    expect(sent('auth/email/send-code')).toHaveLength(1)
    expect(screen.getByRole('button', { name: '发送中…' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('邮箱不合格：提示在邮箱框下，不发请求', async () => {
    const { fetch } = open()
    fill({ email: 'alice@' })
    await userEvent.click(codeButton())
    expect(screen.getByLabelText('邮箱')).toHaveAccessibleDescription('请输入正确的邮箱地址')
    expect(screen.getByLabelText('邮箱')).toHaveFocus()
    expect(fetch).not.toHaveBeenCalled()
    type('邮箱', 'bob@example.com')
    expect(screen.getByLabelText('邮箱')).not.toHaveAttribute('aria-invalid')
  })

  it.each([
    ['60 秒以内限流：倒计时', error(429, '发送太频繁', 42), '42 秒后重发'],
    ['超过 60 秒：只显示提示', error(429, '发送太频繁', 1800), '获取验证码'],
    ['发信失败：可立即重试', error(503, '邮件发送失败，请稍后重试'), '获取验证码'],
  ])('%s', async (_, answer, label) => {
    open({ 'auth/email/send-code': [answer] })
    fill()
    await userEvent.click(codeButton())
    const alert = await screen.findByRole('alert')
    const button = screen.getByRole('button', { name: label })
    expect(button.compareDocumentPosition(alert)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(scrollIntoView.mock.contexts.at(-1)).toContainElement(alert)
    expectInputsKept()
  })

  it.each([
    ['发送成功', ok({ resendAfterSeconds: 60 })],
    ['限流', error(429, '发送太频繁', 42)],
  ])('回复到达前改了邮箱（%s）：不用在新邮箱上', async (_, answer) => {
    const send = later()
    open({ 'auth/email/send-code': [send.reply] })
    fill()
    await userEvent.click(codeButton())
    type('邮箱', 'bob@example.com')
    await send.arrive(answer)
    expect(codeButton()).not.toHaveAttribute('aria-disabled')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('改邮箱后「已发送」提示消失', async () => {
    open()
    fill()
    await userEvent.click(codeButton())
    expect(await screen.findByText(SENT)).toBeInTheDocument()
    type('邮箱', 'bob@example.com')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})

describe('失败提示在操作处可见 / 找回密码页', () => {
  it('发验证码失败后改邮箱：提示消失', async () => {
    open({ 'auth/email/send-code': [error(503, '邮件发送失败，请稍后重试')] })
    fill()
    await userEvent.click(codeButton())
    await screen.findByRole('alert')
    type('验证码', '654321')
    expect(screen.getByRole('alert')).toBeInTheDocument()
    type('邮箱', 'bob@example.com')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('重新发验证码：提交按钮旁的失败提示留着', async () => {
    open({ 'auth/password/reset': [error(400, '验证码错误或已过期')] })
    fill()
    await userEvent.click(submitButton())
    await screen.findByRole('alert')
    await userEvent.click(codeButton())
    await screen.findByText(SENT)
    expect(screen.getByRole('alert')).toHaveTextContent('验证码错误或已过期')
  })
})

describe('用验证码重置密码', () => {
  it.each([
    ['带同一个 next', NEXT, `/login?reset=1&next=${encodeURIComponent(BLOG)}`],
    ['没有 next', '', '/login?reset=1'],
    ['丢掉不合法的 next', '?next=https%3A%2F%2Fevil.example%2F', '/login?reset=1'],
  ])('重置成功：回到登录页，%s', async (_, search, href) => {
    open({}, { search })
    fill()
    await userEvent.click(submitButton())
    await waitFor(() => expect(replace.mock.calls).toEqual([[href]]))
  })

  it('验证码错误：提示在按钮正上方并滚动到可见处，三个输入框保留', async () => {
    open({ 'auth/password/reset': [error(400, '验证码错误或已过期')] })
    fill()
    await userEvent.click(submitButton())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('验证码错误或已过期')
    expect(alert.nextElementSibling).toBe(submitButton())
    expect(scrollIntoView.mock.contexts.at(-1)).toContainElement(alert)
    expect(submitButton()).not.toHaveAttribute('aria-disabled')
    expect(replace).not.toHaveBeenCalled()
    expectInputsKept()
  })

  it('连点只发一次：提交，进行中也不能再发验证码', async () => {
    const { sent } = open({ 'auth/password/reset': ['pending'] })
    fill()
    await userEvent.dblClick(submitButton())
    await userEvent.click(codeButton())
    expect(sent('auth/password/reset')).toHaveLength(1)
    expect(sent('auth/email/send-code')).toEqual([])
    expect(screen.getByRole('button', { name: '正在重置…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it.each([['发验证码先回'], ['重置先回']])(
    '两个请求同时进行（%s）：两条提示都留着',
    async (order) => {
      const send = later()
      const reset = later()
      open({ 'auth/email/send-code': [send.reply], 'auth/password/reset': [reset.reply] })
      fill()
      await userEvent.click(codeButton())
      await userEvent.click(submitButton())
      const replies = [
        () => send.arrive(error(503, '邮件发送失败，请稍后重试')),
        () => reset.arrive(error(400, '验证码错误或已过期')),
      ]
      if (order === '重置先回') replies.reverse()
      for (const reply of replies) await reply()
      expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual([
        expect.stringContaining('邮件发送失败，请稍后重试'),
        expect.stringContaining('验证码错误或已过期'),
      ])
    },
  )

  it.each([
    ['合法的 next 保留', NEXT, `/login${NEXT}`],
    ['不合法的 next 丢掉', '?next=%2F%2Fevil.example', '/login'],
  ])('返回登录链接：%s', (_, search, href) => {
    open({}, { search })
    expect(screen.getByRole('link', { name: '返回登录' })).toHaveAttribute('href', href)
  })
})

describe('页面语言跟随访客选择 / 找回密码页', () => {
  it('英文浏览器：界面是英文', async () => {
    open({}, { language: 'en-US' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Reset password')
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Email'), 'alice@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'If that email is registered, a code has been sent.',
    )
    expect(screen.getByLabelText('New password')).toBeInTheDocument()
  })
})

describe('失败提示在操作处可见 / 找回密码页字段错误再次通知读屏', () => {
  it.each([
    ['邮箱', { email: 'alice@' }],
    ['验证码', { code: '' }],
    ['新密码', { password: 'abc' }],
  ])('焦点在%s框连续按两次回车：第二次的 alert 是新节点', async (label, values) => {
    open()
    fill(values)
    await userEvent.type(screen.getByLabelText(label), '{Enter}')
    const first = screen.getByRole('alert')

    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent(first.textContent)
    expect(screen.getByRole('alert')).not.toBe(first)
  })
})

describe('页面语言跟随访客选择', () => {
  it('填到一半切换：字段错误和两处服务端提示消失，已填内容保留', async () => {
    open({
      'auth/email/send-code': [error(429, '验证码发送太频繁')],
      'auth/password/reset': [error(400, '验证码不对')],
    })
    type('邮箱', 'alice@example.com')
    await userEvent.click(screen.getByRole('button', { name: '获取验证码' }))
    await screen.findByText('验证码发送太频繁')
    type('验证码', '123456')
    type('新密码', 'abc12345')

    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))

    expect(screen.queryByText('验证码发送太频繁')).toBeNull()
    expect(screen.getByLabelText('Email')).toHaveValue('alice@example.com')
    expect(screen.getByLabelText('Verification code')).toHaveValue('123456')
    expect(screen.getByLabelText('New password')).toHaveValue('abc12345')
  })

  it('填到一半切换：提交失败的服务端提示和字段错误消失', async () => {
    open({ 'auth/password/reset': [error(400, '验证码不对')] })
    type('邮箱', 'alice@example.com')
    type('验证码', '123456')
    type('新密码', 'abc12345')
    await userEvent.click(screen.getByRole('button', { name: '重置密码' }))
    await screen.findByText('验证码不对')
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    expect(screen.queryByText('验证码不对')).toBeNull()

    type('Email', 'alice@')
    await userEvent.click(screen.getByRole('button', { name: 'Reset password' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a valid email address.')
  })
})
