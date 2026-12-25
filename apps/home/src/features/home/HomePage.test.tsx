import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Shell } from '../../app/Shell'
import { origins } from '../../lib/config/origins'
import { HomePage } from '.'

function open(search = '') {
  render(
    <MemoryRouter initialEntries={[`/${search}`]}>
      <HomePage />
    </MemoryRouter>,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('主页内容与入口', () => {
  it('主页内容与入口 / 三个入口', () => {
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
    ['zh-CN', 'zh-CN', '账号已注销。'],
    ['en-US', 'en', 'Your account has been deleted.'],
  ])('%s：显示注销成功，不改主页的语言', (preferred, lang, text) => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([preferred])
    document.documentElement.lang = 'zh-CN'
    open('?notice=account-deleted')
    expect(screen.getByRole('status')).toHaveTextContent(text)
    expect(screen.getByRole('status').closest('[lang]')).toHaveAttribute('lang', lang)
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(screen.getByRole('link', { name: '博客' })).toBeInTheDocument()
  })

  it.each(['', '?notice=other'])('地址是 /%s 时不显示', (search) => {
    open(search)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
