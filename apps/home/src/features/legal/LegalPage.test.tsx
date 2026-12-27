import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { LegalPage } from './LegalPage'

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const DOCUMENT = { version: '2026-12-25', html: '<p>协议正文</p>', language: 'zh' }

function open(kind: 'terms' | 'privacy', browser: string, ...replies: Response[]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([browser])
  const fetch = vi.fn<typeof globalThis.fetch>()
  for (const response of replies) fetch.mockResolvedValueOnce(response)
  vi.stubGlobal('fetch', fetch)
  render(
    <I18nProvider>
      <SwitchLang to="en" />
      <LegalPage kind={kind} />
    </I18nProvider>,
  )
  return fetch
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('协议页面安全展示 / 版本与语言', () => {
  it('显示版本号与净化后的正文，正文容器的 lang 是响应的 language', async () => {
    const fetch = open(
      'terms',
      'en-US',
      reply(200, { ...DOCUMENT, html: '<script>x()</script><p>协议正文</p>' }),
    )

    const text = await screen.findByText('协议正文')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Terms of Service')
    expect(screen.getByText('Version 2026-12-25')).toBeInTheDocument()
    expect(text.parentElement).toHaveAttribute('lang', 'zh')
    expect(text.parentElement?.querySelector('script')).toBeNull()
    expect(fetch.mock.calls[0][0]).toBe('/api/legal/terms')
  })

  it('表格的滚动容器可以用键盘聚焦', async () => {
    open(
      'privacy',
      'zh-CN',
      reply(200, { ...DOCUMENT, html: '<table><tr><td>单元格</td></tr></table>' }),
    )

    const cell = await screen.findByText('单元格')
    expect(cell.closest('[data-table-scroll]')).toHaveAttribute('tabindex', '0')
  })

  it.each([
    ['zh-CN', ['表格 1', '表格 2']],
    ['en-US', ['Table 1', 'Table 2']],
  ])('表格的滚动容器有名字，读屏聚焦时知道是什么（%s）', async (browser, names) => {
    const table = '<table><tr><td>单元格</td></tr></table>'
    open('privacy', browser, reply(200, { ...DOCUMENT, html: table + table }))
    await screen.findAllByText('单元格')
    for (const name of names) {
      expect(screen.getByRole('region', { name })).toHaveAttribute('data-table-scroll')
    }
  })
})

describe('协议页面安全展示 / 加载失败后重试', () => {
  it('第一次 500 显示提示与「重试」，点击后显示版本与正文', async () => {
    const fetch = open(
      'privacy',
      'zh-CN',
      reply(500, { statusCode: 500, message: 'boom' }),
      reply(200, DOCUMENT),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('协议内容暂时无法加载，请稍后重试')
    expect(screen.queryByText(/boom/)).toBeNull()

    expect(document.body).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()

    expect(await screen.findByText('协议正文')).toBeInTheDocument()
    expect(screen.getByText('版本 2026-12-25')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls[1][0]).toBe('/api/legal/privacy')
  })
})

describe('协议页面安全展示 / 加载中', () => {
  it('超过 1 秒才显示加载占位', async () => {
    vi.useFakeTimers()
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    render(
      <I18nProvider>
        <LegalPage kind="terms" />
      </I18nProvider>,
    )

    await act(() => vi.advanceTimersByTimeAsync(999))
    expect(screen.queryByRole('status')).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(screen.getByRole('status')).toHaveTextContent('正在加载')
  })
})

describe('协议页面安全展示 / 唯一的 HTML 出口', () => {
  it('dangerouslySetInnerHTML 只在 LegalBody.tsx，带写明理由的 eslint 例外', () => {
    const src = join(import.meta.dirname, '../..')
    const found = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .map((name) => join(src, name))
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .filter((file) => readFileSync(file, 'utf8').includes('dangerouslySetInnerHTML'))

    expect(found.map((file) => relative(src, file))).toEqual(['features/legal/LegalBody.tsx'])
    expect(readFileSync(found[0], 'utf8')).toMatch(
      /eslint-disable-next-line react\/no-danger -- .+/,
    )
  })
})

describe('协议页面安全展示 / 正文第一个标题与页面标题重复', () => {
  const headings = () => screen.getAllByRole('heading').map((h) => `${h.tagName} ${h.textContent}`)

  it.each([
    ['terms', 'zh-CN', '用户协议', '我的秘书用户协议'],
    ['privacy', 'zh-CN', '隐私政策', '我的秘书隐私政策'],
    ['terms', 'en-US', 'Terms of Service', 'mysecretary Terms of Service'],
    ['privacy', 'en-US', 'Privacy Policy', 'mysecretary Privacy Policy'],
  ] as const)('%s（%s）：相同时只留页面标题', async (kind, browser, title, second) => {
    const html = `<h1> ${title} </h1>\n<h1>${second}</h1><p>协议正文</p>`
    open(kind, browser, reply(200, { ...DOCUMENT, html }))

    await screen.findByText('协议正文')
    expect(headings()).toEqual([`H1 ${title}`, `H2 ${second}`])
  })

  it('第一个标题不同时保留', async () => {
    const html = '<h1>我的秘书用户协议</h1><h2>用户协议</h2><p>协议正文</p>'
    open('terms', 'zh-CN', reply(200, { ...DOCUMENT, html }))

    await screen.findByText('协议正文')
    expect(headings()).toEqual(['H1 用户协议', 'H2 我的秘书用户协议', 'H2 用户协议'])
  })
})

describe('协议页面安全展示 / 只去掉正文开头的重复标题', () => {
  it.each([
    ['前面有段落', '<p>前言</p><h1>用户协议</h1>'],
    ['前面有文字', '前言<h1>用户协议</h1>'],
    ['前面有空段落', '<p></p><h1>用户协议</h1>'],
    ['标题在表格里', '<table><tbody><tr><th><h2>用户协议</h2></th></tr></tbody></table>'],
  ])('%s：保留', async (_case, head) => {
    open('terms', 'zh-CN', reply(200, { ...DOCUMENT, html: `${head}<p>协议正文</p>` }))

    await screen.findByText('协议正文')
    expect(screen.getAllByRole('heading', { name: '用户协议' })).toHaveLength(2)
  })
})

describe('页面语言跟随访客选择 / 协议页面切换', () => {
  it('切换后旧正文消失，带 Accept-Language: en 重新取并显示英文', async () => {
    const fetch = open('terms', 'zh-CN', reply(200, DOCUMENT))
    await screen.findByText('协议正文')
    let answer: (response: Response) => void = () => {}
    fetch.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))

    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Terms of Service')
    expect(screen.queryByText('协议正文')).toBeNull()
    expect(new Headers(fetch.mock.calls[1][1]?.headers).get('Accept-Language')).toBe('en')
    await act(async () =>
      answer(reply(200, { ...DOCUMENT, html: '<p>English terms</p>', language: 'en' })),
    )
    expect(await screen.findByText('English terms')).toBeInTheDocument()
  })
})
