import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Shell } from '../../app/Shell'
import { origins } from '../../lib/config/origins'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { HomePage } from '.'

function open(search = '') {
  render(
    <MemoryRouter initialEntries={[`/${search}`]}>
      <I18nProvider>
        <SwitchLang to="en" />
        <HomePage />
      </I18nProvider>
    </MemoryRouter>,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('主页内容与入口', () => {
  it('主页内容与入口 / 三个入口', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    open()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('curryxu')
    expect(screen.getAllByRole('link')).toHaveLength(3)
    expect(screen.getByRole('link', { name: '博客' })).toHaveAttribute('href', origins.blog)
    expect(screen.getByRole('link', { name: '我的秘书' })).toHaveAttribute(
      'href',
      origins.secretary,
    )
    expect(screen.getByRole('link', { name: '账号' })).toHaveAttribute('href', '/account')
  })
})

describe('主页不需要登录', () => {
  it('主页不需要登录：渲染主页不调用任何接口', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    open()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(fetchSpy).toHaveBeenCalledTimes(0)
  })
})

describe('外观与小屏可访问', () => {
  it('外观与小屏可访问：外壳有「跳到正文」链接、页眉和正文地标', () => {
    render(
      <Shell>
        <p>正文</p>
      </Shell>,
    )
    expect(screen.getByRole('link', { name: '跳到正文' })).toHaveAttribute('href', '#main')
    expect(screen.getByRole('banner')).toContainElement(
      screen.getByRole('link', { name: 'curryxu' }),
    )
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
    expect(screen.getByRole('main')).toHaveTextContent('正文')
  })
})

describe('注销账号需二次确认 / 主页上的结果提示', () => {
  it.each([
    ['zh-CN', '账号已注销。', '博客'],
    ['en-US', 'Your account has been deleted.', 'Blog'],
  ])('%s：注销成功提示与主页同一种语言', (preferred, text, blog) => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([preferred])
    open('?notice=account-deleted')
    expect(screen.getByRole('status')).toHaveTextContent(text)
    expect(screen.getByRole('link', { name: blog })).toBeInTheDocument()
  })

  it('语言选择：切换后主页入口与注销提示一起换', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    open('?notice=account-deleted')

    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))

    expect(screen.getByRole('status')).toHaveTextContent('Your account has been deleted.')
    for (const name of ['Blog', 'mysecretary', 'Account']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('navigation', { name: 'Links' })).toBeInTheDocument()
  })

  it.each(['', '?notice=other'])('地址是 /%s 时不显示', (search) => {
    open(search)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
