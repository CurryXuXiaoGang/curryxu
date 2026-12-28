import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SwitchLang } from '../lib/i18n/testing'
import { LocalizedShell } from './LocalizedShell'
import { routes } from './routes'

function open(path: string, language = 'en-US') {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  document.documentElement.lang = 'zh-CN'
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />)
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('页面语言跟随访客选择', () => {
  it.each(['/login', '/register', '/forgot-password', '/account'])(
    '英文浏览器：%s 的 lang 与跳过链接是英文',
    (path) => {
      open(path)
      expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
      expect(document.documentElement.lang).toBe('en')
    },
  )

  it.each([
    ['/legal/terms', 'Terms of Service'],
    ['/legal/privacy', 'Privacy Policy'],
  ])('英文浏览器：%s 是英文页面', async (path, title) => {
    open(path)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Skip to content' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
  })

  it('英文浏览器：主页的 lang 与跳过链接是英文', () => {
    open('/')
    expect(screen.getByRole('link', { name: 'Skip to content' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
  })
})

describe('页面语言跟随访客选择 / 标签页标题', () => {
  it.each([
    ['/news', '每日 AI 新闻', 'Daily AI News'],
    ['/download', '我的秘书', 'mysecretary'],
    ['/login', '登录', 'Sign in'],
    ['/register', '注册', 'Sign up'],
    ['/forgot-password', '重置密码', 'Reset password'],
    ['/account', '账号', 'Account'],
    ['/legal/terms', '用户协议', 'Terms of Service'],
    ['/legal/privacy', '隐私政策', 'Privacy Policy'],
  ])('%s 的标题说明是哪个页面', (path, zh, en) => {
    open(path, 'zh-CN')
    expect(document.title).toBe(`${zh} - curryxu`)
    cleanup()
    open(path, 'en-US')
    expect(document.title).toBe(`${en} - curryxu`)
  })

  it('切换语言后标签页标题跟着换', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    render(
      <LocalizedShell title="signIn">
        <SwitchLang to="en" />
      </LocalizedShell>,
    )
    expect(document.title).toBe('登录 - curryxu')
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    expect(document.title).toBe('Sign in - curryxu')
  })

  it('主页的标题是站名，不随语言变', () => {
    document.title = '别的页面'
    open('/')
    expect(document.title).toBe('curryxu')
  })
})

describe('协议页面安全展示', () => {
  it('从用户协议换到隐私政策时，不留着上一份正文', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    const body = JSON.stringify({ version: '1', html: '<p>协议甲</p>', language: 'zh' })
    vi.stubGlobal('fetch', (url: string) =>
      url === '/api/legal/terms' ? Promise.resolve(new Response(body)) : new Promise(() => {}),
    )
    const router = createMemoryRouter(routes, { initialEntries: ['/legal/terms'] })
    render(<RouterProvider router={router} />)
    await screen.findByText('协议甲')

    await act(() => router.navigate('/legal/privacy'))

    expect(await screen.findByRole('heading', { level: 1, name: '隐私政策' })).toBeInTheDocument()
    expect(screen.queryByText('协议甲')).toBeNull()
  })
})
