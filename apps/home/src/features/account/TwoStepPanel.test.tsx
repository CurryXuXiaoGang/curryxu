import { StrictMode } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { navigate } from '../../lib/navigate'
import { qrPath } from '../../lib/qr'
import { AccountPage } from '.'

vi.mock('../../lib/qr', () => ({ qrPath: vi.fn() }))

const LOGIN = '/login?next=https%3A%2F%2Fcurryxu.com%2Faccount'
const PASSWORD = 'aaaa1111'
const CODE = '111111'
const SECRET = 'AAAABBBBCCCCDDDDEEEEFFFFGGGGHHHH'
const URI = `otpauth://totp/curryxu.com:a%40example.com?secret=${SECRET}&issuer=curryxu.com`
const CODES = Array.from('abcdefghij', (c) => `${c.repeat(5)}-${c.repeat(5)}`)

type Reply = { status: number; body: unknown } | 'offline' | Promise<Response>
const ok = (body: unknown = { success: true }): Reply => ({ status: 200, body })
const fail = (status: number, message: string): Reply => ({
  status,
  body: { statusCode: status, message },
})
const BROKEN = fail(500, 'Internal error')
const status = (enabled: boolean, recoveryCodesLeft = enabled ? 10 : 0) =>
  ok({ enabled, recoveryCodesLeft })
const OFF = status(false)
const ON = status(true)

/** 晚一点才回复的请求 */
function later() {
  let resolve!: (response: Response) => void
  const reply = new Promise<Response>((done) => (resolve = done))
  return {
    reply,
    send: (code: number, body: unknown) =>
      act(async () => resolve(new Response(JSON.stringify(body), { status: code }))),
  }
}

/** 每个接口按顺序回复，用完后重复最后一个 */
function open(replies: Record<string, Reply[]> = {}, language = 'zh-CN', strict = false) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  const user = { id: '10001', email: 'a@example.com', nickname: '小艾' }
  const all: Record<string, Reply[]> = {
    'auth/session': [ok({ status: 'active', user, totpEnabled: false })],
    'auth/logout': [ok()],
    'auth/account/delete': [ok()],
    'auth/totp': [OFF],
    'auth/totp/setup': [ok({ secret: SECRET, otpauthUri: URI })],
    'auth/totp/enable': [ok({ recoveryCodes: CODES })],
    'auth/totp/disable': [ok()],
    'auth/totp/recovery-codes': [ok({ recoveryCodes: CODES })],
    ...replies,
  }
  const fetch = vi.fn<typeof globalThis.fetch>((url) => {
    const queue = all[String(url).replace('/api/', '')] ?? []
    const reply = queue.length > 1 ? queue.shift() : queue[0]
    if (reply === undefined || reply === 'offline') return Promise.reject(new Error('offline'))
    if (reply instanceof Promise) return reply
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
    /** 发到某个接口的请求体 */
    sent: (op: string) =>
      fetch.mock.calls
        .filter(([url]) => url === `/api/${op}`)
        .map(([, init]) => (init?.body ? (JSON.parse(String(init.body)) as unknown) : null)),
  }
}

const button = (name: string) => screen.getByRole('button', { name })
const heading = (name: string) => screen.findByRole('heading', { level: 3, name })
const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))
const type = (label: string, value: string) => userEvent.type(screen.getByLabelText(label), value)

async function toSetup() {
  await click('开启')
  await type('密码', PASSWORD)
  await click('下一步')
  await heading('添加到验证器')
}
async function toCodes() {
  await toSetup()
  await type('验证码', CODE)
  await click('开启')
  await heading('保存恢复码')
}
async function fillManage(entry: string) {
  await click(entry)
  await type('密码', PASSWORD)
  await type('验证码', CODE)
  await click(entry)
}
function clipboard(writeText?: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: writeText && { writeText },
  })
}
/** 浏览器会不会弹离开前确认 */
function asksBeforeLeaving() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

let replace: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  replace = vi.spyOn(navigate, 'replace').mockImplementation(() => {})
  vi.mocked(qrPath).mockResolvedValue({ size: 29, path: 'M4 4h7v1h-7z' })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'clipboard')
})

describe('账号页开启两步验证', () => {
  it('未开启：显示状态、说明和「开启」；只查一次状态', async () => {
    const { sent } = open({}, 'zh-CN', true)
    expect(await heading('两步验证 未开启')).toBeInTheDocument()
    expect(screen.getByText('开启后，登录时还要填手机上的 6 位验证码。')).toBeInTheDocument()
    expect(button('开启')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '关闭两步验证' })).toBeNull()
    expect(sent('auth/totp')).toHaveLength(1)
  })

  it('开启：密码、密钥与验证码、10 个恢复码，确认后状态为「已开启」；每步焦点在标题', async () => {
    const { sent } = open()
    await click('开启')
    expect(await heading('开启两步验证')).toHaveFocus()
    expect(document.body).toHaveTextContent('密码后面直接接上 6 位验证码')
    await type('密码', PASSWORD)
    await click('下一步')
    expect(await heading('添加到验证器')).toHaveFocus()
    expect(sent('auth/totp/setup')).toEqual([{ password: PASSWORD }])

    const code = screen.getByLabelText('验证码')
    expect(code).toHaveAttribute('inputmode', 'numeric')
    expect(code).toHaveAttribute('autocomplete', 'one-time-code')
    expect(screen.queryByRole('button', { name: '改用恢复码' })).toBeNull()
    await type('验证码', ` ${CODE} `)
    await click('开启')
    expect(await heading('保存恢复码')).toHaveFocus()
    expect(sent('auth/totp/enable')).toEqual([{ code: CODE }])
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(CODES)
    expect(document.body).not.toHaveTextContent(SECRET)

    await click('我已保存')
    expect(await heading('两步验证 已开启')).toHaveFocus()
    expect(document.body).toHaveTextContent('恢复码还剩 10 个')
    expect(document.body).not.toHaveTextContent(CODES[0])
    expect(sent('auth/totp')).toHaveLength(1)
  })

  it('密钥 4 位一组、排在二维码前面；二维码由页面自己画；可以直接在验证器里打开', async () => {
    open()
    await toSetup()
    const groups = screen.getByText('AAAA').parentElement!
    expect(Array.from(groups.querySelectorAll('span'), (g) => g.textContent)).toEqual(
      SECRET.match(/.{4}/g),
    )
    // 手动选中复制时也不带空格
    expect(groups.textContent).toBe(SECRET)
    const qr = await screen.findByRole('img', { name: '两步验证二维码' })
    expect(qrPath).toHaveBeenCalledWith(URI)
    expect(qr).toHaveAttribute('viewBox', '0 0 29 29')
    for (const before of [groups, button('复制密钥'), screen.getByLabelText('验证码')]) {
      expect(before.compareDocumentPosition(qr)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    }
    expect(screen.getByRole('link', { name: '在验证器里打开' })).toHaveAttribute('href', URI)
  })

  it('otpauthUri 不是 otpauth 地址：不给链接', async () => {
    open({ 'auth/totp/setup': [ok({ secret: SECRET, otpauthUri: 'https://example.com/' })] })
    await toSetup()
    expect(screen.queryByRole('link', { name: '在验证器里打开' })).toBeNull()
  })

  it('二维码加载失败：说明改用密钥，仍可继续', async () => {
    vi.mocked(qrPath).mockRejectedValue(new Error('chunk'))
    open()
    await toSetup()
    expect(await screen.findByText('二维码暂时无法显示，请用上面的密钥。')).toBeInTheDocument()
    expect(screen.getByLabelText('验证码')).toBeInTheDocument()
  })

  it('复制密钥不带空格，复制恢复码每行一个，并告诉读屏', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    open()
    await toSetup()
    clipboard(writeText)
    await click('复制密钥')
    await waitFor(() => expect(screen.getByText('已复制').closest('[role=status]')).not.toBeNull())
    expect(writeText).toHaveBeenLastCalledWith(SECRET)
    await type('验证码', CODE)
    await click('开启')
    await heading('保存恢复码')
    expect(screen.queryByText('已复制')).toBeNull()
    await click('复制')
    expect(await screen.findByText('已复制')).toBeInTheDocument()
    expect(writeText).toHaveBeenLastCalledWith(CODES.join('\n'))
  })

  it.each([
    ['没有剪贴板', undefined],
    ['被拒绝', () => Promise.reject(new Error('denied'))],
  ])('复制失败（%s）：提示手动复制，密钥已选中', async (_, writeText) => {
    open()
    await toSetup()
    clipboard(writeText)
    await click('复制密钥')
    expect(await screen.findByRole('alert')).toHaveTextContent('没能复制，请手动选中后复制')
    expect(String(window.getSelection())).toBe(SECRET)
  })

  it('密码错误与刷新：输错密码提示「密码错误」停在原步，可以再试', async () => {
    const { sent } = open({
      'auth/totp/setup': [fail(400, '密码错误'), ok({ secret: SECRET, otpauthUri: URI })],
    })
    await click('开启')
    await type('密码', PASSWORD)
    await click('下一步')
    expect(await screen.findByRole('alert')).toHaveTextContent('密码错误')
    expect(screen.getByLabelText('密码')).toHaveValue(PASSWORD)
    await click('下一步')
    expect(await heading('添加到验证器')).toBeInTheDocument()
    expect(sent('auth/totp/setup')).toHaveLength(2)
  })

  it('没填就提交：框下提示并聚焦，不发请求', async () => {
    const { sent } = open()
    await click('开启')
    await click('下一步')
    expect(screen.getByLabelText('密码')).toHaveFocus()
    expect(screen.getByLabelText('密码')).toHaveAccessibleDescription('请输入密码')
    expect(sent('auth/totp/setup')).toEqual([])
  })

  it('连点「开启」只发一次', async () => {
    const wait = later()
    const { sent } = open({ 'auth/totp/enable': [wait.reply] })
    await toSetup()
    await type('验证码', CODE)
    await userEvent.dblClick(button('开启'))
    expect(button('正在提交…')).toHaveAttribute('aria-disabled', 'true')
    expect(sent('auth/totp/enable')).toHaveLength(1)
  })

  it('验证码错误：停在原步，密钥还在', async () => {
    open({ 'auth/totp/enable': [fail(400, '验证码错误或已用过')] })
    await toSetup()
    await type('验证码', CODE)
    await click('开启')
    expect(await screen.findByRole('alert')).toHaveTextContent('验证码错误或已用过')
    expect(screen.getByText('AAAA')).toBeInTheDocument()
  })

  it('取消：回到状态，密钥丢弃', async () => {
    open()
    await toSetup()
    await click('取消')
    expect(await heading('两步验证 未开启')).toHaveFocus()
    expect(document.body).not.toHaveTextContent('AAAA')
  })

  it.each([
    ['断网', 'offline' as const],
    ['网关出错', BROKEN],
    ['已经开启', fail(409, '两步验证已经开启')],
  ])('开启请求失败后重新查状态（%s）：其实已开启，提示重新生成恢复码', async (_, reply) => {
    const { sent } = open({ 'auth/totp': [OFF, ON], 'auth/totp/enable': [reply] })
    await toSetup()
    await type('验证码', CODE)
    await click('开启')
    expect(await heading('两步验证 已开启')).toHaveFocus()
    expect(screen.getByRole('heading', { name: '两步验证 已开启' })).toHaveAccessibleDescription(
      /两步验证已经开启，但这里没有拿到恢复码/,
    )
    expect(button('重新生成恢复码')).toBeInTheDocument()
    expect(sent('auth/totp')).toHaveLength(2)
    expect(button('退出登录')).not.toHaveAttribute('aria-disabled')
  })

  it('开启请求失败后重新查状态：没开启，留在原步，已填内容保留', async () => {
    open({ 'auth/totp/enable': ['offline'] })
    await toSetup()
    await type('验证码', CODE)
    await click('开启')
    expect(await screen.findByRole('alert')).toHaveTextContent('服务暂时不可用，请稍后重试')
    expect(screen.getByLabelText('验证码')).toHaveValue(CODE)
  })

  it('状态查不到：提示和「重试」，账号页其余部分照常', async () => {
    open({ 'auth/totp': [BROKEN, OFF] })
    expect(await screen.findByRole('alert')).toHaveTextContent('暂时查不到两步验证的状态')
    expect(button('退出登录')).toBeInTheDocument()
    await click('重试')
    expect(await heading('两步验证 未开启')).toHaveFocus()
  })
})

describe('账号页开启两步验证 / 离开恢复码页面前要确认', () => {
  it('未点「我已保存」：刷新或关闭会弹浏览器确认，退出和注销停用；确认后恢复', async () => {
    const { sent } = open()
    await toSetup()
    expect(asksBeforeLeaving()).toBe(false)
    await type('验证码', CODE)
    await click('开启')
    await heading('保存恢复码')
    expect(asksBeforeLeaving()).toBe(true)
    await click('退出登录')
    await click('注销账号')
    expect(button('退出登录')).toHaveAttribute('aria-disabled', 'true')
    expect(sent('auth/logout')).toEqual([])
    expect(screen.queryByRole('heading', { name: '确认注销账号' })).toBeNull()

    await click('我已保存')
    expect(asksBeforeLeaving()).toBe(false)
    await click('退出登录')
    await waitFor(() => expect(replace.mock.calls).toEqual([['/']]))
  })

  it('开启请求还没回来时也不能退出，免得恢复码丢了', async () => {
    const wait = later()
    const { sent } = open({ 'auth/totp/enable': [wait.reply] })
    await toSetup()
    await type('验证码', CODE)
    await click('开启')
    await click('退出登录')
    expect(sent('auth/logout')).toEqual([])
    expect(asksBeforeLeaving()).toBe(true)
    await wait.send(400, { statusCode: 400, message: '验证码错误或已用过' })
    expect(button('退出登录')).not.toHaveAttribute('aria-disabled')
    expect(asksBeforeLeaving()).toBe(false)
  })

  it('换恢复码的请求还没回来时，刷新或关闭也会弹浏览器确认', async () => {
    open({ 'auth/totp': [ON], 'auth/totp/recovery-codes': [later().reply] })
    await fillManage('重新生成恢复码')
    expect(asksBeforeLeaving()).toBe(true)
  })

  it('未点「我已保存」：「修改密码」点不动、键盘也打不开，读屏报停用；确认后恢复', async () => {
    open()
    // 点按和回车都触发 click；没被取消就会离开本页
    const clicks: boolean[] = []
    const record = (event: Event) => {
      clicks.push(!event.defaultPrevented)
      event.preventDefault()
    }
    await toCodes()
    window.addEventListener('click', record)
    onTestFinished(() => window.removeEventListener('click', record))
    const link = screen.getByRole('link', { name: '修改密码' })
    expect(link).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(link)
    link.focus()
    await userEvent.keyboard('{Enter}')
    expect(clicks).toEqual([false, false])
    await click('我已保存')
    expect(link).not.toHaveAttribute('aria-disabled')
    clicks.length = 0
    await userEvent.click(link)
    expect(clicks).toEqual([true])
  })

  it.each([
    ['我的秘书', /^我的秘书/],
    ['博客', /^博客/],
    ['用户协议', '用户协议'],
    ['隐私政策', '隐私政策'],
    ['去确认', '去确认'],
  ])(
    '账号页的登录和安全 / 恢复码未确认时 / 确认保存后恢复：「%s」链接点击和回车都不跳转，确认后恢复',
    async (_, name) => {
      const user = { id: '10001', email: 'a@example.com', nickname: '小艾' }
      // 「去确认」只在要重新确认协议时出现
      open({
        'auth/session': [ok({ status: 'terms_required', user, totpEnabled: false })],
      })
      const clicks: boolean[] = []
      const record = (event: Event) => {
        clicks.push(!event.defaultPrevented)
        event.preventDefault()
      }
      await toCodes()
      window.addEventListener('click', record)
      onTestFinished(() => window.removeEventListener('click', record))
      const link = screen.getByRole('link', { name })
      const href = link.getAttribute('href')
      expect(href).toMatch(/^(https:|\/)/)
      expect(link).toHaveAttribute('aria-disabled', 'true')
      await userEvent.click(link)
      link.focus()
      await userEvent.keyboard('{Enter}')
      expect(clicks).toEqual([false, false])
      await click('我已保存')
      expect(link).not.toHaveAttribute('aria-disabled')
      expect(link).toHaveAttribute('href', href)
      clicks.length = 0
      await userEvent.click(link)
      link.focus()
      await userEvent.keyboard('{Enter}')
      expect(clicks).toEqual([true, true])
    },
  )

  it('账号页的登录和安全 / 恢复码未确认时：账号内容里的链接全部停用，提示说明点「我已保存」之后才能用；恢复码步骤说明关闭时还要用一个 / 看到说明', async () => {
    const user = { id: '10001', email: 'a@example.com', nickname: '小艾' }
    open({ 'auth/session': [ok({ status: 'terms_required', user, totpEnabled: false })] })
    await toCodes()
    expect(
      screen.getByText(
        '手机不在身边时，可以用恢复码登录，每个只能用一次。用它登录会用掉一个，关闭两步验证还要再用一个。这些恢复码只显示这一次，点「我已保存」之后才能用这一页的其他功能。',
      ),
    ).toBeInTheDocument()
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(6)
    for (const link of links) expect(link).toHaveAttribute('aria-disabled', 'true')
  })

  it('正在退出时不能再操作两步验证', async () => {
    open({ 'auth/logout': [later().reply] })
    await heading('两步验证 未开启')
    await click('退出登录')
    await click('开启')
    expect(screen.queryByLabelText('密码')).toBeNull()
  })
})

describe('账号页开启两步验证 / 会话失效时直接去登录页', () => {
  const expired = { statusCode: 401, message: '登录已过期，请重新登录' }

  // 浏览器在 replace 的那一刻决定要不要弹确认；用户选了留下，表单就一直停在提交中
  it.each([
    ['开启', 'auth/totp/enable', false],
    ['开启', 'auth/totp/enable', true],
    ['重新生成恢复码', 'auth/totp/recovery-codes', false],
    ['重新生成恢复码', 'auth/totp/recovery-codes', true],
  ])('%s（%s，重新查状态才发现：%s）：跳转时不再弹离开前确认', async (entry, op, followUp) => {
    const wait = later()
    const asked: boolean[] = []
    replace.mockImplementation(() => void asked.push(asksBeforeLeaving()))
    const before = entry === '开启' ? OFF : ON
    open({
      'auth/totp': followUp ? [before, fail(401, expired.message)] : [before],
      [op]: [wait.reply],
    })
    if (entry === '开启') {
      await toSetup()
      await type('验证码', CODE)
      await click('开启')
    } else await fillManage(entry)
    expect(asksBeforeLeaving()).toBe(true)
    await wait.send(followUp ? 500 : 401, expired)
    await waitFor(() => expect(replace.mock.calls).toEqual([[LOGIN]]))
    expect(asked).toEqual([false])
  })
})

describe('账号页开启两步验证 / 结果不明且状态也查不到', () => {
  const NOTICE = /两步验证已经开启，但这里没有拿到恢复码/

  it('开启：取消时重新查状态，其实已开启就提示重新生成恢复码', async () => {
    const { sent } = open({
      'auth/totp': [OFF, 'offline', ON],
      'auth/totp/enable': ['offline'],
    })
    await toSetup()
    await type('验证码', CODE)
    await click('开启')
    expect(await screen.findByRole('alert')).toHaveTextContent('服务暂时不可用')
    await click('取消')
    expect(await heading('两步验证 已开启')).toHaveFocus()
    expect(screen.getByText(NOTICE)).toBeInTheDocument()
    expect(sent('auth/totp')).toHaveLength(3)
  })

  it('开启：取消时还是查不到，显示查不到而不是「未开启」；重试后提示仍在', async () => {
    open({
      'auth/totp': [OFF, 'offline', 'offline', ON],
      'auth/totp/enable': [fail(409, '两步验证已经开启')],
    })
    await toSetup()
    await type('验证码', CODE)
    await click('开启')
    await screen.findByRole('alert')
    await click('取消')
    expect(await screen.findByText(/暂时查不到两步验证的状态/)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('未开启')
    await click('重试')
    expect(await heading('两步验证 已开启')).toBeInTheDocument()
    expect(screen.getByText(NOTICE)).toBeInTheDocument()
  })

  it('开启：取消时查到没开启，不提示恢复码', async () => {
    open({ 'auth/totp': [OFF, 'offline', OFF], 'auth/totp/enable': ['offline'] })
    await toSetup()
    await type('验证码', CODE)
    await click('开启')
    await screen.findByRole('alert')
    await click('取消')
    expect(await heading('两步验证 未开启')).toBeInTheDocument()
    expect(screen.queryByText(NOTICE)).toBeNull()
  })

  it('关闭：取消时重新查状态，其实已关闭就显示「未开启」', async () => {
    const { sent } = open({
      'auth/totp': [ON, 'offline', OFF],
      'auth/totp/disable': ['offline'],
    })
    await fillManage('关闭两步验证')
    await screen.findByRole('alert')
    await click('取消')
    expect(await heading('两步验证 未开启')).toHaveFocus()
    expect(sent('auth/totp')).toHaveLength(3)
  })
})

describe('账号页关闭两步验证与换恢复码', () => {
  it.each([
    ['开启', OFF, 'auth/totp/setup'],
    ['关闭两步验证', ON, 'auth/totp/disable'],
  ])('账号已锁定（429），%s：显示服务端提示，已填内容保留，可以取消', async (entry, now, op) => {
    const locked = '登录失败次数过多，账号已临时锁定，请 15 分钟后再试'
    const { sent } = open({ 'auth/totp': [now], [op]: [fail(429, locked)] })
    await click(entry)
    await type('密码', PASSWORD)
    if (entry === '开启') await click('下一步')
    else {
      await type('验证码', CODE)
      await click(entry)
    }
    expect(await screen.findByRole('alert')).toHaveTextContent(locked)
    expect(screen.getByLabelText('密码')).toHaveValue(PASSWORD)
    expect(sent('auth/totp')).toHaveLength(1)
    await click('取消')
    expect(await heading(now === OFF ? '两步验证 未开启' : '两步验证 已开启')).toBeInTheDocument()
  })

  it('已开启：显示剩余个数，「关闭两步验证」和「重新生成恢复码」都在', async () => {
    open({ 'auth/totp': [status(true, 3)] })
    expect(await heading('两步验证 已开启')).toBeInTheDocument()
    expect(document.body).toHaveTextContent('恢复码还剩 3 个')
    expect(button('关闭两步验证')).toBeInTheDocument()
    expect(button('重新生成恢复码')).toBeInTheDocument()
    expect(screen.queryByText(/请重新生成一组/)).toBeNull()
  })

  it('关闭：输入密码和验证码后才发请求，状态变为「未开启」；登录时输入验证码 / 账号页关闭步骤不显示', async () => {
    const { sent } = open({ 'auth/totp': [ON] })
    await click('关闭两步验证')
    expect(await heading('关闭两步验证')).toHaveFocus()
    expect(button('改用恢复码')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'support@curryxu.com' })).toBeNull()
    expect(document.body).not.toHaveTextContent('support@curryxu.com')
    await click('关闭两步验证')
    expect(screen.getByLabelText('密码')).toHaveFocus()
    expect(sent('auth/totp/disable')).toEqual([])
    await type('密码', PASSWORD)
    await type('验证码', CODE)
    await click('关闭两步验证')
    expect(await heading('两步验证 未开启')).toHaveFocus()
    expect(sent('auth/totp/disable')).toEqual([{ password: PASSWORD, code: CODE }])
  })

  it('关闭：没有收到回复但其实已关闭，显示「未开启」', async () => {
    open({ 'auth/totp': [ON, OFF], 'auth/totp/disable': ['offline'] })
    await fillManage('关闭两步验证')
    expect(await heading('两步验证 未开启')).toBeInTheDocument()
  })

  it.each([2, 0])('快用完：剩 %i 个时提示重新生成；生成后显示新的 10 个', async (left) => {
    const { sent } = open({ 'auth/totp': [status(true, left)] })
    expect(await screen.findByText(`恢复码只剩 ${left} 个，请重新生成一组。`)).toBeInTheDocument()
    await click('重新生成恢复码')
    expect(screen.queryByRole('button', { name: '改用恢复码' })).toBeNull()
    await type('密码', PASSWORD)
    await type('验证码', CODE)
    await click('重新生成恢复码')
    expect(await heading('保存恢复码')).toHaveFocus()
    expect(sent('auth/totp/recovery-codes')).toEqual([{ password: PASSWORD, code: CODE }])
    expect(screen.getAllByRole('listitem')).toHaveLength(10)
    expect(asksBeforeLeaving()).toBe(true)
    await click('我已保存')
    expect(document.body).toHaveTextContent('恢复码还剩 10 个')
    expect(screen.queryByText(/请重新生成一组/)).toBeNull()
  })

  it('换恢复码没有收到回复：说明旧的可能已作废，取消后仍提示', async () => {
    open({ 'auth/totp': [ON], 'auth/totp/recovery-codes': ['offline'] })
    await fillManage('重新生成恢复码')
    expect(await screen.findByRole('alert')).toHaveTextContent('旧的恢复码可能已经作废')
    await click('取消')
    await heading('两步验证 已开启')
    expect(document.body).toHaveTextContent('旧的恢复码可能已经作废')
  })

  it.each([
    ['关闭两步验证', 'auth/totp/disable'],
    ['重新生成恢复码', 'auth/totp/recovery-codes'],
  ])('%s：会话已失效，去带 next 的登录页', async (entry, op) => {
    open({ 'auth/totp': [ON], [op]: [fail(401, '登录已过期，请重新登录')] })
    await fillManage(entry)
    await waitFor(() => expect(replace.mock.calls).toEqual([[LOGIN]]))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('未登录：跳到登录页，不显示也不查两步验证的状态', async () => {
    const { sent } = open({ 'auth/session': [ok({ status: 'anonymous' })] })
    await waitFor(() => expect(replace.mock.calls).toEqual([[LOGIN]]))
    expect(document.body).not.toHaveTextContent('两步验证')
    expect(sent('auth/totp')).toEqual([])
  })

  it('未登录：查状态时会话已失效，去登录页', async () => {
    open({ 'auth/totp': [fail(401, '登录已过期，请重新登录')] })
    await waitFor(() => expect(replace.mock.calls).toEqual([[LOGIN]]))
  })
})

describe('账号页开启两步验证 / 切换语言与后退缓存', () => {
  it('切换语言：步骤、密钥和已填内容保留，服务端提示丢掉，不重发请求', async () => {
    const { sent } = open({ 'auth/totp/enable': [fail(400, '验证码错误或已用过')] })
    await toSetup()
    await type('验证码', CODE)
    await click('开启')
    await screen.findByRole('alert')
    await click('切换到 en')
    expect(await heading('Add it to your authenticator')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('Verification code')).toHaveValue(CODE)
    expect(screen.getByText('AAAA')).toBeInTheDocument()
    expect(sent('auth/totp')).toHaveLength(1)
    expect(sent('auth/totp/setup')).toHaveLength(1)
  })

  it('切换语言：恢复码还在，仍要确认', async () => {
    open()
    await toCodes()
    await click('切换到 en')
    expect(await heading('Save your recovery codes')).toBeInTheDocument()
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(10)
    expect(asksBeforeLeaving()).toBe(true)
  })

  it.each([
    ['密钥', toSetup, OFF, '两步验证 未开启', 'AAAA'],
    ['恢复码', toCodes, ON, '两步验证 已开启', CODES[0]],
  ])('从后退缓存回来：丢掉%s，回到状态', async (_, go, next, title, gone) => {
    open({ 'auth/totp': [OFF, next] })
    await go()
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    expect(await heading(title)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(gone)
    expect(asksBeforeLeaving()).toBe(false)
    expect(button('退出登录')).not.toHaveAttribute('aria-disabled')
  })
})

describe('账号页开启两步验证 / 从后退缓存回来后才收到回复', () => {
  async function restoreWhileEnabling() {
    const wait = later()
    open({ 'auth/totp': [OFF], 'auth/totp/enable': [wait.reply] })
    await toSetup()
    await type('验证码', CODE)
    await click('开启')
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    await heading('两步验证 未开启')
    return wait
  }

  it('恢复码不再显示，退出和离开不受影响', async () => {
    const wait = await restoreWhileEnabling()
    await wait.send(200, { recoveryCodes: CODES })
    expect(document.body).not.toHaveTextContent(CODES[0])
    expect(button('退出登录')).not.toHaveAttribute('aria-disabled')
    expect(asksBeforeLeaving()).toBe(false)
  })

  it('过期的 401 不把页面带走', async () => {
    const wait = await restoreWhileEnabling()
    await wait.send(401, { statusCode: 401, message: '登录已过期，请重新登录' })
    expect(replace).not.toHaveBeenCalled()
  })
})

describe('两步验证界面的安全与可访问性', () => {
  it('不外泄：地址、本地存储和控制台里没有密钥、验证码、恢复码', async () => {
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    )
    open()
    await toCodes()
    const seen = JSON.stringify([
      window.location.href,
      { ...localStorage },
      { ...sessionStorage },
      logs.map((log) => log.mock.calls),
    ])
    for (const value of [SECRET, CODE, PASSWORD, ...CODES]) expect(seen).not.toContain(value)
  })

  it('只用键盘：回车提交每一步', async () => {
    open()
    const entry = await screen.findByRole('button', { name: '开启' })
    entry.focus()
    await userEvent.keyboard('{Enter}')
    await type('密码', `${PASSWORD}{Enter}`)
    await heading('添加到验证器')
    await type('验证码', `${CODE}{Enter}`)
    expect(await heading('保存恢复码')).toHaveFocus()
  })

  it('英文界面', async () => {
    open({ 'auth/totp': [ON] }, 'en-US')
    expect(await heading('Two-step verification On')).toBeInTheDocument()
    fireEvent.click(button('Turn off two-step verification'))
    expect(button('Use a recovery code')).toBeInTheDocument()
  })
})
