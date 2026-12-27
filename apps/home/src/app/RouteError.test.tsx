import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { navigate } from '../lib/navigate'
import { routes } from './routes'

function broken(): never {
  throw new Error('boom')
}
vi.mock('../features/home', () => ({ HomePage: broken }))
vi.mock('../features/account', () => ({ AccountPage: broken }))
vi.mock('../features/sign-in', () => ({
  LoginPage: broken,
  RegisterPage: broken,
  ForgotPasswordPage: broken,
}))
// 懒加载的块下载失败
vi.mock('../features/legal', () => {
  throw new Error('Failed to fetch dynamically imported module')
})

let reload: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  reload = vi.spyOn(navigate, 'reload').mockImplementation(() => {})
  // React 与路由会把错误打到控制台
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

function open(path: string, language: string) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />)
}

const UNAVAILABLE = '服务暂时不可用，请稍后重试'
const UNAVAILABLE_EN = 'Service is temporarily unavailable. Please try again later.'
const LEGAL = '协议内容暂时无法加载，请稍后重试'
const LEGAL_EN = 'The document could not be loaded. Please try again later.'

describe('页面出错时显示本页语言的提示和「重试」', () => {
  it.each([
    ['/', 'zh-CN', 'curryxu', UNAVAILABLE, '重试'],
    ['/', 'en-US', 'curryxu', UNAVAILABLE_EN, 'Try again'],
    ['/login', 'zh-CN', '登录', UNAVAILABLE, '重试'],
    ['/register', 'en-US', 'Sign up', UNAVAILABLE_EN, 'Try again'],
    ['/forgot-password', 'zh-CN', '重置密码', UNAVAILABLE, '重试'],
    ['/account', 'en-US', 'Account', UNAVAILABLE_EN, 'Try again'],
    ['/legal/terms', 'zh-CN', '用户协议', LEGAL, '重试'],
    ['/legal/privacy', 'en-US', 'Privacy Policy', LEGAL_EN, 'Try again'],
  ])('%s（%s）', async (path, language, title, message, retry) => {
    open(path, language)
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title)
    expect(document.body).not.toHaveTextContent(/boom|Failed to fetch|Unexpected Application Error/)

    await userEvent.click(screen.getByRole('button', { name: retry }))
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
