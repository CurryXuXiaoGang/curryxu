import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { navigate } from '../../lib/navigate'
import { AccountPage } from '.'

const LOGIN = '/login?next=https%3A%2F%2Fcurryxu.com%2Faccount'
const user = { id: '10001', email: 'alice@example.com', nickname: '小艾', nicknameRev: 0 }
const SHARED = '我的秘书用同一个昵称，那边最多 15 分钟后跟着变。'

type Reply = { status: number; body: unknown } | 'pending' | Promise<Response>
const ok = (body: unknown = { success: true }): Reply => ({ status: 200, body })
const failed = (status: number, message: string): Reply => ({
  status,
  body: { statusCode: status, message },
})
const renamed = (nickname: string) => ok({ nickname, nicknameRev: 1 })
const session = (extra: object = {}, totpEnabled?: boolean) =>
  ok({ status: 'active', user: { ...user, ...extra }, totpEnabled })

/** 每个接口按顺序回复，用完后重复最后一个 */
function open(replies: Record<string, Reply[]> = {}) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  const all: Record<string, Reply[]> = {
    'auth/session': [session()],
    'auth/nickname': [renamed('阿明')],
    'auth/refresh': [ok()],
    ...replies,
  }
  const fetch = vi.fn<typeof globalThis.fetch>((url) => {
    const queue = all[String(url).replace('/api/', '')] ?? []
    const reply = queue.length > 1 ? queue.shift() : queue[0]
    if (reply === undefined) return Promise.reject(new Error(`没有准备 ${String(url)} 的回复`))
    if (reply === 'pending') return new Promise(() => {})
    if (reply instanceof Promise) return reply
    return Promise.resolve(new Response(JSON.stringify(reply.body), { status: reply.status }))
  })
  vi.stubGlobal('fetch', fetch)
  render(
    <I18nProvider>
      <SwitchLang to="en" />
      <AccountPage />
    </I18nProvider>,
  )
  return {
    sent: (op: string) =>
      fetch.mock.calls
        .filter(([url]) => url === `/api/${op}`)
        .map(([, init]) => (init?.body ? (JSON.parse(String(init.body)) as unknown) : undefined)),
  }
}

/** 一个由用例决定什么时候回来的回复 */
function later() {
  let resolve: (response: Response) => void = () => {}
  const reply = new Promise<Response>((done) => (resolve = done))
  const send = (status: number, body: unknown) =>
    act(async () => resolve(new Response(JSON.stringify(body), { status })))
  return { reply, send }
}

const button = (name: string) => screen.getByRole('button', { name })
const click = (name: string) => userEvent.click(button(name))
const input = () => screen.getByRole('textbox', { name: '昵称' })
const editing = () => screen.queryByRole('textbox', { name: '昵称' })
const card = (name: string) => screen.getByRole('heading', { level: 2, name })
async function edit(entry = '修改昵称') {
  await userEvent.click(await screen.findByRole('button', { name: entry }))
}
async function rename(value: string) {
  await userEvent.clear(input())
  if (value) await userEvent.type(input(), value)
}

let replace: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  replace = vi.spyOn(navigate, 'replace').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('账号页修改昵称', () => {
  it('账号页修改昵称：就地展开，预填当前值、焦点在输入框，手机键盘的设置齐全', async () => {
    open()
    expect(await screen.findByText(SHARED)).toBeInTheDocument()
    await edit()
    expect(input()).toHaveValue('小艾')
    expect(input()).toHaveFocus()
    expect(input()).toHaveAttribute('autocomplete', 'nickname')
    expect(input()).toHaveAttribute('enterkeyhint', 'done')
    expect(input()).not.toHaveAttribute('maxlength')
    expect(input()).toHaveAccessibleDescription('1 到 20 个字符')
    expect(screen.getByText(SHARED)).toBeInTheDocument()
    expect(card('小艾')).toBeInTheDocument()
    expect(button('保存')).toHaveAttribute('type', 'submit')
    expect(button('取消')).toHaveAttribute('type', 'button')
  })

  it('账号页修改昵称 / 保存成功：名片和头像更新、续期一次、焦点回到「修改昵称」', async () => {
    const { sent } = open()
    await edit()
    await rename('  阿明 ')
    await click('保存')
    expect(await screen.findByRole('status')).toHaveTextContent('昵称已保存')
    expect(card('阿明')).toBeInTheDocument()
    expect(screen.getByText('阿', { exact: true })).toHaveAttribute('aria-hidden', 'true')
    expect(editing()).toBeNull()
    expect(button('修改昵称')).toHaveFocus()
    expect(sent('auth/nickname')).toEqual([{ nickname: '阿明' }])
    expect(sent('auth/refresh')).toHaveLength(1)
  })

  it('账号页修改昵称 / 保存成功：续期失败仍显示「昵称已保存」；再次编辑时提示消失', async () => {
    open({ 'auth/refresh': [failed(500, 'x')] })
    await edit()
    await rename('阿明')
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('status')).toHaveTextContent('昵称已保存')
    expect(screen.queryByRole('alert')).toBeNull()
    await edit()
    expect(input()).toHaveValue('阿明')
    expect(screen.queryByText('昵称已保存')).toBeNull()
  })

  it('账号页名片 / 没有昵称：「设置昵称」打开空输入框，保存后变成「修改昵称」', async () => {
    open({ 'auth/session': [session({ nickname: null })] })
    await edit('设置昵称')
    expect(input()).toHaveValue('')
    await userEvent.type(input(), '阿明')
    await click('保存')
    expect(await screen.findByRole('button', { name: '修改昵称' })).toHaveFocus()
    expect(card('阿明')).toBeInTheDocument()
  })

  it('账号页修改昵称 / 不合格或取消：清空后保存给提示、不发请求，Esc 退出、原昵称不变', async () => {
    const { sent } = open()
    await edit()
    await rename('')
    await click('保存')
    expect(screen.getByRole('alert')).toHaveTextContent('请输入昵称')
    expect(input()).toHaveAttribute('aria-invalid', 'true')
    expect(input()).toHaveAccessibleDescription(/请输入昵称/)
    expect(input()).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(editing()).toBeNull()
    expect(card('小艾')).toBeInTheDocument()
    expect(button('修改昵称')).toHaveFocus()
    expect(sent('auth/nickname')).toEqual([])
    await edit()
    expect(input()).toHaveValue('小艾')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('账号页修改昵称 / 不合格或取消：点「取消」丢掉改动', async () => {
    const { sent } = open()
    await edit()
    await rename('阿明')
    await click('取消')
    expect(editing()).toBeNull()
    expect(card('小艾')).toBeInTheDocument()
    expect(button('修改昵称')).toHaveFocus()
    expect(sent('auth/nickname')).toEqual([])
  })

  it.each([
    ['21 个字符', '名'.repeat(21), '昵称最多 20 个字符'],
    ['换行', '阿\u2028明', '昵称不能包含换行'],
  ])('账号页修改昵称 / 不合格或取消：%s 不发请求', async (_, value, message) => {
    const { sent } = open()
    await edit()
    fireEvent.change(input(), { target: { value } })
    await click('保存')
    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(sent('auth/nickname')).toEqual([])
  })

  it.each([
    ['isComposing', { isComposing: true }],
    ['WebKit 上屏的回车 keyCode 229', { isComposing: false, keyCode: 229 }],
  ])('账号页修改昵称：输入法组字中按回车不提交（%s）', async (_, init) => {
    open()
    await edit()
    // 返回 false：默认动作（表单的隐式提交）被取消
    expect(fireEvent.keyDown(input(), { key: 'Enter', ...init })).toBe(false)
    // Esc 这时是取消组字，不退出编辑
    fireEvent.keyDown(input(), { key: 'Escape', ...init })
    expect(input()).toBeInTheDocument()
    // 组字结束后的回车照常提交
    expect(fireEvent.keyDown(input(), { key: 'Enter', keyCode: 13 })).toBe(true)
  })

  it('账号页修改昵称 / 保存失败：500 在按钮旁提示，保留输入、名片不变、可重试', async () => {
    const { sent } = open({ 'auth/nickname': [failed(500, 'Internal'), renamed('阿明')] })
    await edit()
    await rename('阿明')
    await click('保存')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('保存失败，请稍后重试')
    expect(alert.parentElement).toContainElement(button('保存'))
    expect(input()).toHaveValue('阿明')
    expect(card('小艾')).toBeInTheDocument()
    await click('保存')
    expect(await screen.findByRole('status')).toHaveTextContent('昵称已保存')
    expect(sent('auth/nickname')).toHaveLength(2)
  })

  it.each([
    [400, '名字需要 1 到 20 个字符，不能包含换行', '名字需要 1 到 20 个字符，不能包含换行'],
    [403, '请先阅读并同意最新版用户协议', '保存失败，请稍后重试'],
  ])('账号页修改昵称 / 保存失败：%i 的提示', async (status, message, shown) => {
    open({ 'auth/nickname': [failed(status, message)] })
    await edit()
    await click('保存')
    expect(await screen.findByRole('alert')).toHaveTextContent(shown)
    expect(replace).not.toHaveBeenCalled()
  })

  it('账号页修改昵称 / 保存失败：切换语言保留已填内容、丢掉服务端提示', async () => {
    open({ 'auth/nickname': [failed(400, '服务端的中文提示')] })
    await edit()
    await rename('阿明')
    await click('保存')
    await screen.findByText('服务端的中文提示')
    await click('切换到 en')
    expect(screen.queryByText('服务端的中文提示')).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Nickname' })).toHaveValue('阿明')
    expect(
      screen.getByText('mysecretary uses the same nickname and updates within 15 minutes.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('账号页修改昵称 / 会话已失效：401 去带 next 的登录页', async () => {
    open({ 'auth/nickname': [failed(401, '登录已过期')] })
    await edit()
    await click('保存')
    await waitFor(() => expect(replace.mock.calls).toEqual([[LOGIN]]))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('账号页修改昵称：保存中连点只发一次，不能取消', async () => {
    const { sent } = open({ 'auth/nickname': ['pending'] })
    await edit()
    await userEvent.dblClick(button('保存'))
    await userEvent.keyboard('{Enter}{Escape}')
    expect(button('保存中…')).toHaveAttribute('aria-disabled', 'true')
    expect(button('取消')).toHaveAttribute('aria-disabled', 'true')
    await click('取消')
    expect(input()).toBeInTheDocument()
    expect(sent('auth/nickname')).toHaveLength(1)
  })

  it('账号页修改昵称 / 保存失败：保存途中换了语言，400 仍在按钮旁说明', async () => {
    const wait = later()
    open({ 'auth/nickname': [wait.reply] })
    await edit()
    await click('保存')
    await click('切换到 en')
    await wait.send(400, { statusCode: 400, message: '服务端的中文提示' })
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save. Please try again later.')
    expect(screen.queryByText('服务端的中文提示')).toBeNull()
    expect(screen.getByRole('button', { name: 'Save' })).not.toHaveAttribute('aria-disabled')
  })

  it('账号页修改昵称 / 会话已失效：从后退缓存回来后，迟到的 401 不再跳走', async () => {
    const wait = later()
    open({ 'auth/nickname': [wait.reply] })
    await edit()
    await click('保存')
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    await screen.findByRole('button', { name: '修改昵称' })
    await wait.send(401, { statusCode: 401, message: '登录已过期' })
    expect(replace).not.toHaveBeenCalled()
  })

  it.each([
    ['退出登录', ['退出登录'], 'auth/logout', '/'],
    ['注销账号', ['注销账号', '确认注销'], 'auth/account/delete', '/?notice=account-deleted'],
  ])(
    '账号页修改昵称 / 会话已失效：%s开始后，迟到的 401 不跳登录页',
    async (_, clicks, op, home) => {
      const nickname = later()
      const leave = later()
      open({ 'auth/nickname': [nickname.reply], [op]: [leave.reply] })
      await edit()
      await click('保存')
      for (const name of clicks) await click(name)
      await nickname.send(401, { statusCode: 401, message: '登录已过期' })
      expect(replace).not.toHaveBeenCalled()
      expect(screen.queryByRole('button', { name: '保存中…' })).toBeNull()
      await leave.send(200, { success: true })
      expect(replace.mock.calls).toEqual([[home]])
    },
  )

  it.each([
    ['退出登录', ['退出登录'], 'auth/logout'],
    ['注销账号', ['注销账号', '确认注销'], 'auth/account/delete'],
  ])('账号页修改昵称 / 会话已失效：%s失败后，再保存照常去登录页', async (_, clicks, op) => {
    const nickname = later()
    const leave = later()
    open({
      'auth/nickname': [nickname.reply, failed(401, '登录已过期')],
      [op]: [leave.reply],
    })
    await edit()
    await click('保存')
    for (const name of clicks) await click(name)
    await nickname.send(401, { statusCode: 401, message: '登录已过期' })
    await leave.send(500, { statusCode: 500, message: '出错了' })
    expect(replace).not.toHaveBeenCalled()
    await click('保存')
    await waitFor(() => expect(replace.mock.calls).toEqual([[LOGIN]]))
  })

  it('账号页缺少数据时的显示 / 旧版认证服务：没有 nicknameRev 就不能改昵称', async () => {
    open({ 'auth/session': [session({ nickname: null, nicknameRev: undefined })] })
    await screen.findByRole('heading', { level: 2, name: '还没有昵称' })
    expect(screen.queryByRole('button', { name: /昵称/ })).toBeNull()
    expect(screen.queryByText(SHARED)).toBeNull()
  })
})

describe('账号页的登录和安全 / 恢复码未确认时', () => {
  const totp = {
    'auth/session': [session({}, false)],
    'auth/totp': [ok({ enabled: false, recoveryCodesLeft: 0 })],
    'auth/totp/setup': [ok({ secret: 'AAAA', otpauthUri: 'otpauth://totp/x?secret=AAAA' })],
  }
  async function showCodes() {
    await userEvent.click(await screen.findByRole('button', { name: '开启' }))
    await userEvent.type(screen.getByLabelText('密码'), 'abc12345')
    await click('下一步')
    await userEvent.type(await screen.findByLabelText('验证码'), '123456')
    await click('开启')
  }
  const enabled = ok({ recoveryCodes: ['aaaaa-bbbbb'] })

  it.each([
    ['恢复码已经显示', true],
    ['恢复码还在生成', false],
  ])(
    '账号页的登录和安全 / 恢复码未确认时：保存途中%s，401 不跳走；确认后再保存才去登录',
    async (_, shown) => {
      const nickname = later()
      const enable = later()
      const { sent } = open({
        ...totp,
        'auth/nickname': [nickname.reply, failed(401, '登录已过期')],
        'auth/totp/enable': [enable.reply],
      })
      await screen.findByRole('button', { name: '开启' })
      await edit()
      await rename('阿明')
      await click('保存')
      await showCodes()
      const codes = () => enable.send(200, { recoveryCodes: ['aaaaa-bbbbb'] })
      if (shown) await codes()
      await nickname.send(401, { statusCode: 401, message: '登录已过期' })
      expect(replace).not.toHaveBeenCalled()
      expect(screen.getByRole('alert')).toHaveTextContent('保存失败，请稍后重试')
      expect(input()).toHaveValue('阿明')
      // 两步验证那一步也可能有「取消」，只看改昵称的表单
      const editor = within(input().closest('form')!)
      expect(editor.getByRole('button', { name: '取消' })).not.toHaveAttribute('aria-disabled')
      if (!shown) await codes()
      expect(screen.getByText('aaaaa-bbbbb')).toBeInTheDocument()
      await click('我已保存')
      await click('保存')
      await waitFor(() => expect(replace.mock.calls).toEqual([[LOGIN]]))
      expect(sent('auth/nickname')).toHaveLength(2)
    },
  )

  it('账号页给所有者一个进后台的按钮 / 恢复码还没保存：「管理后台」停用且不离开', async () => {
    open({
      ...totp,
      'auth/session': [ok({ status: 'active', user, totpEnabled: false, owner: true })],
      'auth/totp/enable': [enabled],
    })
    await showCodes()
    await screen.findByRole('heading', { name: '保存恢复码' })
    const link = screen.getByRole('link', { name: '管理后台' })
    expect(link).toHaveAttribute('aria-disabled', 'true')
    // fireEvent 在默认动作被取消时返回 false
    expect(fireEvent.click(link)).toBe(false)
    await click('我已保存')
    expect(link).not.toHaveAttribute('aria-disabled')
  })

  it('账号页的登录和安全 / 恢复码未确认时：改昵称的入口不可用，确认保存后恢复', async () => {
    open({ ...totp, 'auth/totp/enable': [enabled] })
    await showCodes()
    await screen.findByRole('heading', { name: '保存恢复码' })
    expect(button('修改昵称')).toHaveAttribute('aria-disabled', 'true')
    await click('修改昵称')
    expect(editing()).toBeNull()
    await click('我已保存')
    expect(button('修改昵称')).not.toHaveAttribute('aria-disabled')
    await click('修改昵称')
    expect(input()).toBeInTheDocument()
  })

  it('账号页的登录和安全 / 恢复码未确认时：已展开的「保存」和回车不提交，「取消」可用', async () => {
    let send: (response: Response) => void = () => {}
    const wait = new Promise<Response>((resolve) => (send = resolve))
    const { sent } = open({ ...totp, 'auth/totp/enable': [wait] })
    await screen.findByRole('button', { name: '开启' })
    await edit()
    await showCodes()
    expect(button('保存')).toHaveAttribute('aria-disabled', 'true')
    await click('保存')
    await userEvent.type(input(), '{Enter}')
    expect(sent('auth/nickname')).toEqual([])
    await act(async () => send(new Response(JSON.stringify({ recoveryCodes: ['aaaaa-bbbbb'] }))))
    expect(button('保存')).toHaveAttribute('aria-disabled', 'true')
    expect(button('取消')).not.toHaveAttribute('aria-disabled')
    await click('我已保存')
    expect(button('保存')).not.toHaveAttribute('aria-disabled')
    await click('取消')
    expect(editing()).toBeNull()
  })
})
