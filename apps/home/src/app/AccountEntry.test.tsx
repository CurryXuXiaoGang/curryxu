import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../lib/i18n'
import { Shell } from './Shell'

const json =
  (body: unknown, status = 200) =>
  () =>
    Promise.resolve(new Response(JSON.stringify(body), { status }))

const signedIn = (status: 'active' | 'terms_required') =>
  json({ status, user: { id: '1', email: 'alice@example.com', nickname: '小艾' }, mfa: false })

const anonymous = json({ status: 'anonymous' })

async function open(fetchImpl: () => Promise<Response>, language = 'zh-CN') {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  vi.stubGlobal('fetch', fetchImpl)
  render(
    <I18nProvider>
      <Shell>
        <p>正文</p>
      </Shell>
    </I18nProvider>,
  )
  // 查询结果落到页眉之后再断言，否则失败场景看到的只是查询中的样子
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}

const header = () => within(screen.getByRole('banner'))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('页眉的账号入口', () => {
  it('页眉的账号入口 / 已登录时显示账号', async () => {
    await open(signedIn('active'))
    expect(await header().findByRole('link', { name: '账号' })).toHaveAttribute('href', '/account')
    expect(header().queryByRole('link', { name: '登录' })).toBeNull()
    expect(screen.getByRole('banner')).not.toHaveTextContent(/alice|小艾/)
  })

  it('页眉的账号入口 / 需要重新确认协议算已登录', async () => {
    await open(signedIn('terms_required'))
    expect(await header().findByRole('link', { name: '账号' })).toHaveAttribute('href', '/account')
  })

  it('页眉的账号入口 / 未登录显示登录', async () => {
    await open(anonymous)
    expect(await header().findByRole('link', { name: '登录' })).toHaveAttribute('href', '/login')
    expect(header().queryByRole('link', { name: '账号' })).toBeNull()
  })

  it.each([
    ['500', json({}, 500)],
    ['请求抛错', () => Promise.reject(new TypeError('offline'))],
    ['200 但不是 JSON', () => Promise.resolve(new Response('<html>'))],
  ])('页眉的账号入口 / 查询失败显示登录：%s', async (_, fetchImpl) => {
    await open(fetchImpl)
    expect(await header().findByRole('link', { name: '登录' })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([
    ['未登录', anonymous, 'Sign in', '/login'],
    ['已登录', signedIn('active'), 'Account', '/account'],
  ])('页眉的账号入口 / 英文界面与手机菜单：%s', async (_, fetchImpl, name, href) => {
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: media.includes('max-width'),
      media,
      addEventListener() {},
      removeEventListener() {},
    }))
    await open(fetchImpl, 'en-US')
    await userEvent.click(header().getByRole('button', { name: 'Menu' }))
    expect(await header().findByRole('link', { name })).toHaveAttribute('href', href)
  })
})
