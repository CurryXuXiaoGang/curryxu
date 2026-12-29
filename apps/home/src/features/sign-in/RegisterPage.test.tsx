import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { navigate } from '../../lib/navigate'
import { RegisterPage } from '.'

const SECRETARY = 'https://mysecretary.curryxu.com/tasks?id=7'
const NEXT = `?next=${encodeURIComponent(SECRETARY)}`
const user = { id: '10001', email: 'alice@example.com', nickname: '小艾' }
const HINT = '请先勾选同意《用户协议》和《隐私政策》'

type Answer = { status: number; body: unknown }
type Reply = Answer | 'pending' | Promise<Answer>
const ok = (body: unknown = { success: true }): Answer => ({ status: 200, body })
const error = (status: number, message: string, retryAfterSeconds?: number): Answer => ({
  status,
  body: { statusCode: status, message, retryAfterSeconds },
})
const version = (v: string) => ok({ termsVersion: v, privacyVersion: v })
const BROKEN: Reply = { status: 500, body: {} }

/** 每个接口按顺序回复，用完后重复最后一个 */
function open(replies: Record<string, Reply[]> = {}, { language = 'zh-CN', search = NEXT } = {}) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  const all: Record<string, Reply[]> = {
    'auth/session': [ok({ status: 'anonymous' })],
    'legal/version': [version('2026-12-25')],
    'auth/email/send-code': [ok({ resendAfterSeconds: 60 })],
    'auth/register': [ok({ status: 'active' })],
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
    <MemoryRouter initialEntries={[`/register${search}`]}>
      <I18nProvider>
        <SwitchLang to="en" />
        <RegisterPage />
      </I18nProvider>
    </MemoryRouter>,
  )
  return {
    /** 发给某个接口的请求体 */
    sent: (op: string) =>
      fetch.mock.calls
        .filter(([url]) => url === `/api/${op}`)
        .map(([, init]) => (init?.body ? JSON.parse(String(init.body)) : null)),
  }
}

/** 等表单出现、版本也取回来了 */
async function ready() {
  await screen.findByLabelText('邮箱')
  await act(() => new Promise((resolve) => setTimeout(resolve)))
}
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const checkbox = () => screen.getByRole('checkbox')
const codeButton = () => screen.getByRole('button', { name: '获取验证码' })
const submitButton = () => screen.getByRole('button', { name: '注册并登录' })

async function fill({ agree = true, nickname = ' 小艾 ', password = 'abc12345' } = {}) {
  await ready()
  type('邮箱', 'alice@example.com')
  type('验证码', '　123456 ')
  type('昵称', nickname)
  type('密码', password)
  if (agree) await userEvent.click(checkbox())
}
function expectInputsKept() {
  expect(screen.getByLabelText('邮箱')).toHaveValue('alice@example.com')
  expect(screen.getByLabelText('验证码')).toHaveValue('　123456 ')
  expect(screen.getByLabelText('昵称')).toHaveValue(' 小艾 ')
  expect(screen.getByLabelText('密码')).toHaveValue('abc12345')
}

let replace: ReturnType<typeof vi.spyOn>
let scrollIntoView: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  sessionStorage.clear()
  replace = vi.spyOn(navigate, 'replace').mockImplementation(() => {})
  scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('邮箱验证码注册', () => {
  it('注册成功：昵称与验证码去掉首尾空白，带打开页面时的协议版本，跳到去向', async () => {
    const { sent } = open()
    await fill()
    await userEvent.click(submitButton())
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    expect(sent('auth/register')).toEqual([
      {
        email: 'alice@example.com',
        code: '123456',
        password: 'abc12345',
        nickname: '小艾',
        termsVersion: '2026-12-25',
      },
    ])
    expect(sent('legal/version')).toHaveLength(1)
  })

  it('昵称与密码都不合格：只提示昵称，焦点在昵称框，不发请求', async () => {
    const { sent } = open()
    await fill({ nickname: '', password: 'abc' })
    await userEvent.click(submitButton())
    expect(screen.getByLabelText('昵称')).toHaveAccessibleDescription('请输入昵称')
    expect(screen.getByLabelText('昵称')).toHaveFocus()
    expect(screen.getByLabelText('密码')).not.toHaveAttribute('aria-invalid')
    expect(sent('auth/register')).toEqual([])

    await userEvent.type(screen.getByLabelText('昵称'), '艾')
    expect(screen.getByLabelText('昵称')).not.toHaveAttribute('aria-invalid')
  })

  it('连点只发一次：注册，进行中也不能再发验证码', async () => {
    const { sent } = open({ 'auth/register': ['pending'] })
    await fill()
    await userEvent.dblClick(submitButton())
    await userEvent.click(codeButton())
    expect(sent('auth/register')).toHaveLength(1)
    expect(sent('auth/email/send-code')).toEqual([])
    expect(screen.getByRole('button', { name: '正在注册…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('失败提示紧挨注册按钮并滚动到可见处，保留输入，可以再试', async () => {
    const { sent } = open({
      'auth/register': [error(400, '验证码错误或已过期'), ok({ status: 'active' })],
    })
    await fill()
    await userEvent.click(submitButton())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('验证码错误或已过期')
    expect(alert.nextElementSibling).toBe(submitButton())
    expect(scrollIntoView.mock.contexts.at(-1)).toContainElement(alert)
    // 版本没变，勾选保留
    expect(checkbox()).toBeChecked()
    expectInputsKept()

    await userEvent.click(submitButton())
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1))
    expect(sent('auth/register')).toHaveLength(2)
  })

  it('协议版本已过期：取消勾选、按钮旁提示、保留输入；重新勾选后提交新版本', async () => {
    const { sent } = open({
      'legal/version': [version('2026-12-25'), version('2026-12-26')],
      'auth/register': [error(400, '协议版本已更新'), ok({ status: 'active' })],
    })
    await fill()
    await userEvent.click(submitButton())
    const notice = await screen.findByRole('alert')
    expect(notice).toHaveTextContent('协议已更新，请阅读后再确认')
    expect(notice.nextElementSibling).toBe(submitButton())
    expect(checkbox()).not.toBeChecked()
    expectInputsKept()

    await userEvent.click(checkbox())
    expect(screen.queryByText('协议已更新，请阅读后再确认')).toBeNull()
    await userEvent.click(submitButton())
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1))
    expect(sent('auth/register').map((body) => body.termsVersion)).toEqual([
      '2026-12-25',
      '2026-12-26',
    ])
  })

  it('协议版本没取到：提示并重新取，不发注册请求；取到后可以注册', async () => {
    const { sent } = open({ 'legal/version': [BROKEN, version('2026-12-25')] })
    await fill()
    await userEvent.click(submitButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('服务暂时不可用，请稍后重试')
    expect(sent('auth/register')).toEqual([])
    expect(sent('legal/version')).toHaveLength(2)
    await userEvent.click(submitButton())
    await waitFor(() => expect(sent('auth/register')).toHaveLength(1))
  })

  it('协议版本一直没取到，再点一次：同样的提示换成新节点，读屏会再念', async () => {
    open({ 'legal/version': [BROKEN] })
    await fill()
    await userEvent.click(submitButton())
    const first = await screen.findByRole('alert')
    await userEvent.click(submitButton())
    expect(screen.getByRole('alert')).not.toBe(first)
  })
})

describe('注册须同意协议', () => {
  it.each([
    ['获取验证码', codeButton],
    ['注册并登录', submitButton],
  ])('未勾选时点「%s」：提示在按钮旁，勾选框出错并获焦，不发请求', async (_, button) => {
    const { sent } = open()
    await fill({ agree: false })
    expect(button()).not.toHaveAttribute('aria-disabled')
    await userEvent.click(button())

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(HINT)
    // 获取验证码的提示在按钮下方，注册的提示在按钮上方
    const position = button().compareDocumentPosition(alert)
    expect(position).toBe(
      button === codeButton ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING,
    )
    expect(checkbox()).toHaveAttribute('aria-invalid', 'true')
    expect(checkbox()).toHaveAccessibleDescription(HINT)
    expect(checkbox()).toHaveFocus()
    expect(scrollIntoView.mock.contexts.at(-1)).toContainElement(checkbox())
    expect(sent('auth/email/send-code')).toEqual([])
    expect(sent('auth/register')).toEqual([])

    await userEvent.click(checkbox())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(checkbox()).not.toHaveAttribute('aria-invalid')
  })

  it('协议链接在新标签页打开', async () => {
    open()
    await ready()
    for (const [name, href] of [
      ['《用户协议》', '/legal/terms'],
      ['《隐私政策》', '/legal/privacy'],
    ]) {
      const link = screen.getByRole('link', { name })
      expect(link).toHaveAttribute('href', href)
      expect(link).toHaveAttribute('target', '_blank')
      // 新标签页要能带走这次访问选的语言（sessionStorage）
      expect(link).toHaveAttribute('rel', 'opener')
    }
    expect(checkbox()).toHaveAccessibleName('我已阅读并同意《用户协议》和《隐私政策》')
  })
})

describe('发送邮箱验证码', () => {
  it('发送成功：提示去查收，60 秒内再点不发请求，按钮仍可聚焦', async () => {
    const { sent } = open()
    await fill()
    // 读屏只念已经在页面上的区域里新出现的文字
    const live = screen.getByRole('status')
    expect(live).toBeEmptyDOMElement()
    await userEvent.click(codeButton())
    const button = await screen.findByRole('button', { name: '60 秒后重发' })
    expect(screen.getByRole('status')).toBe(live)
    expect(live).toHaveTextContent('验证码已发送，请查收邮件（可能在垃圾邮件里）')
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveFocus()
    await userEvent.click(button)
    expect(sent('auth/email/send-code')).toEqual([
      { email: 'alice@example.com', purpose: 'register' },
    ])
  })

  it('连点只发一次：获取验证码', async () => {
    const { sent } = open({ 'auth/email/send-code': ['pending'] })
    await fill()
    await userEvent.dblClick(codeButton())
    expect(sent('auth/email/send-code')).toHaveLength(1)
    expect(screen.getByRole('button', { name: '发送中…' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('邮箱不合格：提示在邮箱框下，不发请求', async () => {
    const { sent } = open()
    await fill()
    type('邮箱', 'alice@')
    await userEvent.click(codeButton())
    expect(screen.getByLabelText('邮箱')).toHaveAccessibleDescription('请输入正确的邮箱地址')
    expect(screen.getByLabelText('邮箱')).toHaveFocus()
    expect(sent('auth/email/send-code')).toEqual([])
  })

  it.each([
    ['60 秒以内：显示提示并倒计时', 42, '42 秒后重发'],
    ['超过 60 秒：只显示提示', 1800, '获取验证码'],
  ])('429 要求等待%s', async (_, seconds, label) => {
    open({ 'auth/email/send-code': [error(429, '发送太频繁', seconds)] })
    await fill()
    await userEvent.click(codeButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('发送太频繁')
    expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
  })

  it('注册页邮箱已注册：邮箱框下显示原因和保留 next 的「去登录」，不倒计时', async () => {
    open({ 'auth/email/send-code': [error(409, '该邮箱已注册')] })
    await fill()
    await userEvent.click(codeButton())
    const reason = await screen.findByText('该邮箱已注册')
    const field = screen.getByLabelText('邮箱').parentElement!
    expect(field).toContainElement(reason)
    // 读屏：字段下的错误必须在 alert 里
    expect(within(field).getByRole('alert')).toHaveTextContent('该邮箱已注册')
    expect(within(field).getByRole('link', { name: '去登录' })).toHaveAttribute(
      'href',
      `/login${NEXT}`,
    )
    expect(screen.getByLabelText('邮箱')).toHaveFocus()
    expect(codeButton()).not.toHaveAttribute('aria-disabled')

    type('邮箱', 'bob@example.com')
    expect(screen.queryByText('该邮箱已注册')).toBeNull()
  })

  it('全站发信达到上限：按钮旁显示接口的提示，不倒计时', async () => {
    open({ 'auth/email/send-code': [error(503, '邮件发送失败，请稍后重试')] })
    await fill()
    await userEvent.click(codeButton())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('邮件发送失败，请稍后重试')
    expect(codeButton().compareDocumentPosition(alert)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(alert.compareDocumentPosition(screen.getByLabelText('昵称'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(scrollIntoView.mock.contexts.at(-1)).toContainElement(alert)
  })
})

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

describe('发送邮箱验证码 / 注册页换了邮箱', () => {
  it.each([
    ['发送成功', ok({ resendAfterSeconds: 60 })],
    ['邮箱已注册', error(409, '该邮箱已注册')],
    ['限流', error(429, '发送太频繁', 42)],
  ])('回复到达前改了邮箱（%s）：不用在新邮箱上', async (_, answer) => {
    const send = later()
    open({ 'auth/email/send-code': [send.reply] })
    await fill()
    await userEvent.click(codeButton())
    type('邮箱', 'bob@example.com')
    await send.arrive(answer)

    expect(codeButton()).not.toHaveAttribute('aria-disabled')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(screen.getByLabelText('邮箱')).not.toHaveAttribute('aria-invalid')
  })

  it('改邮箱后「已发送」提示消失', async () => {
    open()
    await fill()
    await userEvent.click(codeButton())
    expect(await screen.findByText(/验证码已发送/)).toBeInTheDocument()
    type('邮箱', 'bob@example.com')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})

describe('失败提示在操作处可见 / 注册页', () => {
  it('发验证码失败后改邮箱：提示消失', async () => {
    open({ 'auth/email/send-code': [error(503, '邮件发送失败，请稍后重试')] })
    await fill()
    await userEvent.click(codeButton())
    await screen.findByRole('alert')
    type('昵称', '艾艾')
    expect(screen.getByRole('alert')).toBeInTheDocument()
    type('邮箱', 'bob@example.com')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('改邮箱不影响「请先勾选」的提示', async () => {
    open()
    await fill({ agree: false })
    await userEvent.click(codeButton())
    type('邮箱', 'bob@example.com')
    expect(screen.getByRole('alert')).toHaveTextContent(HINT)
  })

  it('重新发验证码：提交按钮旁的失败提示留着', async () => {
    open({ 'auth/register': [error(400, '验证码错误或已过期')] })
    await fill()
    await userEvent.click(submitButton())
    await screen.findByRole('alert')
    await userEvent.click(codeButton())
    await screen.findByText(/验证码已发送/)
    expect(screen.getByRole('alert')).toHaveTextContent('验证码错误或已过期')
  })
})

describe('失败提示在操作处可见 / 注册页两个请求同时进行', () => {
  it.each([['发验证码先回'], ['注册先回']])('%s：两条提示都留着', async (order) => {
    const send = later()
    const register = later()
    open({ 'auth/email/send-code': [send.reply], 'auth/register': [register.reply] })
    await fill()
    await userEvent.click(codeButton())
    await userEvent.click(submitButton())
    const replies = [
      () => send.arrive(error(503, '邮件发送失败，请稍后重试')),
      () => register.arrive(error(400, '验证码错误或已过期')),
    ]
    if (order === '注册先回') replies.reverse()
    for (const reply of replies) await reply()

    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual([
      expect.stringContaining('邮件发送失败，请稍后重试'),
      expect.stringContaining('验证码错误或已过期'),
    ])
  })
})

describe('已登录时不再要求输密码 / 注册页', () => {
  it('已登录：续期后跳到去向，不显示表单', async () => {
    const { sent } = open({
      'auth/session': [ok({ status: 'active', user })],
      'auth/refresh': [ok()],
    })
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    expect(sent('auth/refresh')).toHaveLength(1)
    expect(screen.queryByLabelText('邮箱')).toBeNull()
  })

  it('需要重新确认协议：转到登录页并保留 next', async () => {
    open({ 'auth/session': [ok({ status: 'terms_required', user })] })
    await waitFor(() => expect(replace.mock.calls).toEqual([[`/login${NEXT}`]]))
    expect(screen.queryByLabelText('邮箱')).toBeNull()
  })

  it('续期遇到服务端错误：提示并可重试，不跳', async () => {
    open({
      'auth/session': [ok({ status: 'active', user })],
      'auth/refresh': [BROKEN, ok()],
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('服务暂时不可用，请稍后重试')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('注册')
    expect(replace).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
  })
})

describe('账号页面的外观与可访问性 / 注册页换画面后的焦点', () => {
  it('第一次打开不移动焦点；点「重试」换成表单后焦点在标题', async () => {
    open({
      'auth/session': [ok({ status: 'active', user }), ok({ status: 'anonymous' })],
      'auth/refresh': [BROKEN],
    })
    await screen.findByRole('alert')
    expect(document.body).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: '重试' }))
    await ready()
    expect(screen.getByRole('heading', { level: 1, name: '注册' })).toHaveFocus()
  })
})

describe('登录后的去向 / 注册页', () => {
  it.each([
    ['合法的 next 保留', NEXT, `/login${NEXT}`],
    ['不合法的 next 丢掉', '?next=https%3A%2F%2Fevil.example%2F', '/login'],
  ])('去登录链接：%s', async (_, search, href) => {
    open({}, { search })
    await ready()
    expect(screen.getByRole('link', { name: '去登录' })).toHaveAttribute('href', href)
  })
})

describe('页面语言跟随访客选择 / 注册页', () => {
  it('英文浏览器：界面是英文', async () => {
    open({}, { language: 'en-US' })
    await userEvent.click(await screen.findByRole('button', { name: 'Send code' }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please agree to the Terms of Service and Privacy Policy first.',
    )
    expect(checkbox()).toHaveAccessibleName(
      'I have read and agree to the Terms of Service and Privacy Policy',
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sign up')
    await userEvent.click(checkbox())
    await userEvent.type(screen.getByLabelText('Email'), 'alice@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }))
    expect(await screen.findByRole('button', { name: 'Resend in 60s' })).toBeInTheDocument()
  })
})

describe('失败提示在操作处可见 / 注册页字段错误再次通知读屏', () => {
  it.each([
    ['昵称', { nickname: '' }],
    ['密码', { password: 'abc' }],
  ])('焦点在%s框连续按两次回车：第二次的 alert 是新节点', async (label, values) => {
    open()
    await fill(values)
    await userEvent.type(screen.getByLabelText(label), '{Enter}')
    const first = screen.getByRole('alert')

    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent(first.textContent)
    expect(screen.getByRole('alert')).not.toBe(first)
  })

  it('连点两次「获取验证码」，邮箱都不合格：第二次的 alert 是新节点', async () => {
    open()
    await ready()
    await userEvent.click(checkbox())
    await userEvent.click(codeButton())
    const first = screen.getByRole('alert')

    await userEvent.click(codeButton())
    expect(screen.getByRole('alert')).not.toBe(first)
  })
})

describe('页面语言跟随访客选择', () => {
  const switchToEnglish = () => userEvent.click(screen.getByRole('button', { name: '切换到 en' }))

  it('填到一半切换：邮箱、昵称保留，服务端提示消失', async () => {
    open({ 'auth/register': [error(429, '尝试次数过多')] })
    await fill()
    await userEvent.click(submitButton())
    await screen.findByText('尝试次数过多')

    await switchToEnglish()

    expect(screen.queryByText('尝试次数过多')).toBeNull()
    expect(screen.getByLabelText('Email')).toHaveValue('alice@example.com')
    expect(screen.getByLabelText('Nickname')).toHaveValue(' 小艾 ')
    expect(checkbox()).toBeChecked()
  })

  it('填到一半切换：已注册的字段错误和「获取验证码」旁的提示消失', async () => {
    open({ 'auth/email/send-code': [error(409, '该邮箱已注册')] })
    await fill()
    await userEvent.click(codeButton())
    await screen.findByText('该邮箱已注册')

    await switchToEnglish()

    expect(screen.queryByText('该邮箱已注册')).toBeNull()
    expect(screen.getByLabelText('Email')).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('填到一半切换：没勾选协议的提示消失', async () => {
    open()
    await ready()
    await userEvent.click(submitButton())
    expect(screen.getByRole('alert')).toHaveTextContent(HINT)

    await switchToEnglish()

    expect(screen.queryByRole('alert')).toBeNull()
    expect(checkbox()).not.toHaveAttribute('aria-invalid')
  })
})

describe('页面语言跟随访客选择 / 协议已更新的提示不因切换语言丢失', () => {
  const NOTICE = 'The terms have been updated. Please read them and confirm again.'
  const replies = () => ({
    'legal/version': [version('2026-12-25'), version('2026-12-26')],
    'auth/register': [error(400, '协议版本已更新'), ok({ status: 'active' })],
  })

  it('请求途中切换语言：取消勾选的同时用新语言说明原因', async () => {
    open(replies())
    await fill()
    fireEvent.click(submitButton())
    fireEvent.click(screen.getByRole('button', { name: '切换到 en' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(NOTICE)
    expect(checkbox()).not.toBeChecked()
  })

  it('提示出现后切换语言：提示换成新语言，重新勾选后消失', async () => {
    open(replies())
    await fill()
    await userEvent.click(submitButton())
    await screen.findByText('协议已更新，请阅读后再确认')

    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    expect(screen.getByRole('alert')).toHaveTextContent(NOTICE)

    await userEvent.click(checkbox())
    expect(screen.queryByText(NOTICE)).toBeNull()
  })
})
