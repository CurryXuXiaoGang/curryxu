import { StrictMode } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { navigate } from '../../lib/navigate'
import { LoginPage } from '.'

const SECRETARY = 'https://mysecretary.curryxu.com/'
const user = { id: '10001', email: 'alice@example.com', nickname: '小艾' }

type Reply = { status: number; body: unknown } | 'pending'
const ok = (body: unknown = { success: true }): Reply => ({ status: 200, body })
const error = (status: number, message: string): Reply => ({
  status,
  body: { statusCode: status, message },
})
const version = (v: string) => ok({ termsVersion: v, privacyVersion: v })
const OUTDATED = error(400, '协议版本已更新，请重新阅读')

/** 打开一个需要重新确认协议的登录页；每个接口按顺序回复，用完后重复最后一个 */
function open(replies: Record<string, Reply[]> = {}, language = 'zh-CN', strict = false) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  const all: Record<string, Reply[]> = {
    'auth/session': [ok({ status: 'terms_required', user })],
    'legal/version': [version('2026-12-25')],
    'auth/terms/agree': [ok()],
    'auth/refresh': [ok()],
    'auth/logout': [ok()],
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
    <MemoryRouter initialEntries={[`/login?next=${encodeURIComponent(SECRETARY)}`]}>
      <I18nProvider>
        <SwitchLang to="en" />
        <LoginPage />
      </I18nProvider>
    </MemoryRouter>
  )
  render(strict ? <StrictMode>{page}</StrictMode> : page)
  return {
    /** 发给某个接口的请求体 */
    sent: (op: string) =>
      fetch.mock.calls
        .filter(([url]) => url === `/api/${op}`)
        .map(([, init]) => (init?.body ? JSON.parse(String(init.body)) : null)),
  }
}

/** 等确认页出现、版本也取回来了 */
async function ready() {
  const button = await screen.findByRole('button', { name: '同意并继续' })
  await act(() => new Promise((resolve) => setTimeout(resolve)))
  return button
}
const agree = () => screen.getByRole('button', { name: '同意并继续' })
const signOut = () => screen.getByRole('button', { name: '退出登录' })

let replace: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  sessionStorage.clear()
  replace = vi.spyOn(navigate, 'replace').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('重新确认新版协议', () => {
  it('显示两份协议（新标签页）、两个按钮和账号页链接，同意前不跳', async () => {
    const { sent } = open()
    await ready()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('用户协议已更新')
    for (const [name, href] of [
      ['用户协议', '/legal/terms'],
      ['隐私政策', '/legal/privacy'],
    ]) {
      const link = screen.getByRole('link', { name })
      expect(link).toHaveAttribute('href', href)
      expect(link).toHaveAttribute('target', '_blank')
      // 新标签页要能带走这次访问选的语言（sessionStorage）
      expect(link).toHaveAttribute('rel', 'opener')
    }
    expect(screen.getByRole('link', { name: '管理账号' })).toHaveAttribute('href', '/account')
    expect(signOut()).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
    expect(sent('auth/terms/agree')).toEqual([])
    expect(sent('auth/refresh')).toEqual([])
  })

  it('打开时只取一次版本（开发模式的重复挂载也是）', async () => {
    const { sent } = open({}, 'zh-CN', true)
    await ready()
    expect(sent('legal/version')).toHaveLength(1)
  })

  it('同意后回到来路：同意一次、续期一次，然后跳', async () => {
    const { sent } = open()
    await userEvent.click(await ready())
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    expect(sent('auth/terms/agree')).toEqual([{ version: '2026-12-25' }])
    expect(sent('auth/refresh')).toHaveLength(1)
  })

  it('连点只发一次，进行中不能同时退出', async () => {
    const { sent } = open({ 'auth/terms/agree': ['pending'] })
    await userEvent.dblClick(await ready())
    await userEvent.click(signOut())
    expect(sent('auth/terms/agree')).toHaveLength(1)
    expect(sent('auth/logout')).toEqual([])
    expect(screen.getByRole('button', { name: '正在提交…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('确认期间版本又更新：提示重新阅读、不跳，再点提交新版本', async () => {
    const { sent } = open({
      'legal/version': [version('2026-12-25'), version('2026-12-26')],
      'auth/terms/agree': [OUTDATED, ok()],
    })
    await userEvent.click(await ready())
    expect(await screen.findByRole('alert')).toHaveTextContent('协议已更新，请阅读后再确认')
    expect(replace).not.toHaveBeenCalled()
    expect(sent('auth/refresh')).toEqual([])

    await userEvent.click(agree())
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    expect(sent('auth/terms/agree')).toEqual([{ version: '2026-12-25' }, { version: '2026-12-26' }])
  })

  it('确认期间版本又更新：返回 400 但版本没变，显示接口的提示', async () => {
    const { sent } = open({ 'auth/terms/agree': [error(400, '请求内容不正确')] })
    await userEvent.click(await ready())
    expect(await screen.findByRole('alert')).toHaveTextContent('请求内容不正确')
    expect(sent('legal/version')).toHaveLength(2)
    expect(replace).not.toHaveBeenCalled()
  })

  it('版本没取到：按钮旁提示并重新取，不发同意请求；取到后可以同意', async () => {
    const { sent } = open({ 'legal/version': [{ status: 500, body: {} }, version('2026-12-25')] })
    await userEvent.click(await ready())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('服务暂时不可用，请稍后重试')
    expect(alert.nextElementSibling).toBe(agree())
    expect(sent('auth/terms/agree')).toEqual([])
    expect(sent('legal/version')).toHaveLength(2)

    await userEvent.click(agree())
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    expect(sent('auth/terms/agree')).toEqual([{ version: '2026-12-25' }])
  })

  it('续期失败：提示、不跳，可以再点', async () => {
    const { sent } = open({ 'auth/refresh': [{ status: 500, body: {} }, ok()] })
    await userEvent.click(await ready())
    expect(await screen.findByRole('alert')).toHaveTextContent('服务暂时不可用，请稍后重试')
    expect(replace).not.toHaveBeenCalled()

    await userEvent.click(agree())
    await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    expect(sent('auth/refresh')).toHaveLength(2)
  })

  it('退出登录成功后回到表单', async () => {
    const { sent } = open()
    await ready()
    await userEvent.click(signOut())
    expect(await screen.findByLabelText('密码')).toBeInTheDocument()
    expect(sent('auth/logout')).toHaveLength(1)
    expect(replace).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1, name: '登录' })).toHaveFocus()
  })

  it.each(['auth/terms/agree', 'auth/refresh'])(
    '登录已过期（%s 返回 401）：回到登录表单，去向不变',
    async (op) => {
      open({
        [op]: [error(401, '登录已过期，请重新登录')],
        'auth/login': [ok({ status: 'active' })],
      })
      await userEvent.click(await ready())
      await userEvent.type(await screen.findByLabelText('邮箱'), 'alice@example.com')
      expect(replace).not.toHaveBeenCalled()
      await userEvent.type(screen.getByLabelText('密码'), 'abc12345')
      await userEvent.click(screen.getByRole('button', { name: '登录' }))
      await waitFor(() => expect(replace.mock.calls).toEqual([[SECRETARY]]))
    },
  )

  it('打开时就需要确认：不移动焦点', async () => {
    open()
    await ready()
    expect(document.body).toHaveFocus()
  })

  it('版本一直没取到，再点一次：同样的提示换成新节点，读屏会再念', async () => {
    open({ 'legal/version': [{ status: 500, body: {} }] })
    await userEvent.click(await ready())
    const first = await screen.findByRole('alert')
    await userEvent.click(agree())
    expect(screen.getByRole('alert')).not.toBe(first)
    expect(screen.getByRole('alert')).toHaveTextContent('服务暂时不可用，请稍后重试')
  })

  it('退出登录失败：按钮旁提示，留在确认页', async () => {
    open({ 'auth/logout': [{ status: 500, body: {} }] })
    await ready()
    await userEvent.click(signOut())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('退出失败，请稍后重试')
    expect(alert.nextElementSibling).toBe(signOut())
    expect(screen.queryByLabelText('密码')).toBeNull()
  })

  it('页面语言跟随访客选择：英文', async () => {
    open({}, 'en-US')
    expect(await screen.findByRole('button', { name: 'Agree and continue' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Terms updated')
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })
})

describe('页面语言跟随访客选择', () => {
  it('确认协议时切换语言仍在确认页，服务端提示消失', async () => {
    const { sent } = open({ 'auth/terms/agree': [error(429, '尝试次数过多')] })
    await ready()
    await userEvent.click(screen.getByRole('button', { name: '同意并继续' }))
    await screen.findByText('尝试次数过多')

    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    await act(() => new Promise((resolve) => setTimeout(resolve)))

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Terms updated')
    expect(screen.getByRole('button', { name: 'Agree and continue' })).toBeInTheDocument()
    expect(screen.queryByText('尝试次数过多')).toBeNull()
    expect(sent('auth/session')).toHaveLength(1)
  })
})

describe('页面语言跟随访客选择 / 协议已更新的提示不因切换语言丢失', () => {
  const switchToEnglish = () => userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
  const NOTICE = 'The terms have been updated. Please read them and confirm again.'
  const replies = () => ({
    'legal/version': [version('2026-12-25'), version('2026-12-26')],
    'auth/terms/agree': [OUTDATED, ok()],
  })

  it('请求途中切换语言：回复回来后用新语言说明协议已更新', async () => {
    open(replies())
    await ready()
    // 点下去、回复还没处理时就切换
    fireEvent.click(screen.getByRole('button', { name: '同意并继续' }))
    fireEvent.click(screen.getByRole('button', { name: '切换到 en' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(NOTICE)
    expect(replace).not.toHaveBeenCalled()
  })

  it('提示出现后切换语言：提示换成新语言，不消失', async () => {
    open(replies())
    await userEvent.click(await ready())
    await screen.findByText('协议已更新，请阅读后再确认')

    await switchToEnglish()

    expect(screen.getByRole('alert')).toHaveTextContent(NOTICE)
  })
})
