import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Shell } from '../../app/Shell'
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
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('主页内容与个人介绍', () => {
  it('主页内容与个人介绍 / 访客看到个人介绍', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 6, 1))
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    open()
    expect(screen.getByRole('heading', { level: 1, name: '你好，我是 Curry' })).toBeInTheDocument()
    expect(screen.getByText('解决方案架构师 · 上海')).toBeInTheDocument()
    expect(screen.getByText(/超过 16 年/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Curry' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '更多介绍' })).toHaveAttribute('href', '#about')
    expect(screen.getByRole('link', { name: '我的秘书' })).toHaveAttribute(
      'href',
      'https://mysecretary.curryxu.com',
    )
    expect(screen.getByRole('heading', { level: 2, name: '关于我' })).toBeInTheDocument()
  })

  it('主页内容与个人介绍：切换成英文后个人介绍是英文', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    open()
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Hi, I’m Curry' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'More about me' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'mysecretary' })).toBeInTheDocument()
  })

  it('主页内容与个人介绍 / 跳到关于我：带 #about 打开时滚到「关于我」', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    open('#about')
    expect(scroll).toHaveBeenCalled()
    expect(scroll.mock.contexts[0]).toHaveProperty('id', 'about')
  })

  it('主页内容与个人介绍：不带 #about 打开时不滚动', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    open()
    expect(scroll).not.toHaveBeenCalled()
  })
})

describe('主页不需要登录', () => {
  it('主页不需要登录：渲染主页只向博客取文章，不调用本站接口', async () => {
    const fetchSpy = vi.fn(async () => Response.json({ items: [] }))
    vi.stubGlobal('fetch', fetchSpy)
    open()
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(4))
    expect(fetchSpy.mock.calls.map((call: unknown[]) => call[0])).toEqual([
      // jsdom 的浏览器语言是英文；英文一篇都没有，再问中文
      'https://blog.curryxu.com/api/v1/posts?author=curry&language=en&page_size=3',
      'https://blog.curryxu.com/api/v1/posts?author=curry&language=zh&page_size=3',
      'https://blog.curryxu.com/api/v1/posts?language=en&page_size=3',
      'https://blog.curryxu.com/api/v1/posts?language=zh&page_size=3',
    ])
  })
})

describe('外观与小屏可访问', () => {
  it('外观与小屏可访问：外壳有「跳到正文」链接、页眉和正文地标', () => {
    render(
      <I18nProvider>
        <Shell>
          <p>正文</p>
        </Shell>
      </I18nProvider>,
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
    ['zh-CN', '账号已注销。'],
    ['en-US', 'Your account has been deleted.'],
  ])('%s：注销成功提示与主页同一种语言', (preferred, text) => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([preferred])
    open('?notice=account-deleted')
    expect(screen.getByRole('status')).toHaveTextContent(text)
  })

  it('语言选择：切换后注销提示一起换', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    open('?notice=account-deleted')

    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))

    expect(screen.getByRole('status')).toHaveTextContent('Your account has been deleted.')
  })

  it.each(['', '?notice=other'])('地址是 /%s 时不显示', (search) => {
    open(search)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
