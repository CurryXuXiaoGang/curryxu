import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { origins } from '../lib/config/origins'
import { I18nProvider } from '../lib/i18n'
import { Shell } from './Shell'

function open() {
  return render(
    <I18nProvider>
      <Shell>
        <p>正文</p>
      </Shell>
    </I18nProvider>,
  )
}

/** jsdom 没有视口宽度：让「窄于 768px」这条媒体查询按需要返回 */
function narrowViewport() {
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: media.includes('max-width'),
    media,
    addEventListener() {},
    removeEventListener() {},
  }))
}

const header = () => within(screen.getByRole('banner'))

beforeEach(() => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('{"status":"anonymous"}')))
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('顶部导航', () => {
  it('顶部导航 / 桌面导航', async () => {
    open()
    expect(header().getByRole('link', { name: 'curryxu' })).toHaveAttribute('href', '/')
    expect(header().getByRole('link', { name: '博客' })).toHaveAttribute('href', origins.blog)
    expect(header().getByRole('link', { name: '我的秘书' })).toHaveAttribute(
      'href',
      origins.secretary,
    )
    expect(header().getByRole('link', { name: '每日 AI 新闻' })).toHaveAttribute('href', '/news')
    expect(header().getByRole('button', { name: '下载' })).toHaveAttribute('aria-expanded', 'false')
    expect(await header().findByRole('link', { name: '登录' })).toHaveAttribute('href', '/login')
    expect(header().getByRole('button', { name: 'English' })).toHaveAttribute('lang', 'en')
    expect(header().queryByRole('button', { name: '菜单' })).toBeNull()
  })

  it('顶部导航 / 语言按钮切换页眉文字', async () => {
    open()
    await userEvent.click(header().getByRole('button', { name: 'English' }))

    for (const name of ['Blog', 'mysecretary']) {
      expect(header().getByRole('link', { name })).toBeInTheDocument()
    }
    expect(header().getByRole('link', { name: 'Daily AI News' })).toHaveAttribute('href', '/news')
    expect(await header().findByRole('link', { name: 'Sign in' })).toBeInTheDocument()
    // 排第三：站名之后是博客、我的秘书、早报、账号入口
    expect(
      header()
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['curryxu', 'Blog', 'mysecretary', 'Daily AI News', 'Sign in'])
    expect(header().getByRole('button', { name: 'Download' })).toBeInTheDocument()
    expect(header().getByRole('button', { name: '中文' })).toHaveAttribute('lang', 'zh-CN')
  })

  it('顶部导航 / 手机菜单', async () => {
    narrowViewport()
    open()
    const button = header().getByRole('button', { name: '菜单' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(header().queryByRole('link', { name: '博客' })).toBeNull()
    expect(header().getByRole('button', { name: 'English' })).toBeInTheDocument()

    button.focus()
    await userEvent.keyboard('{Enter}')

    expect(button).toHaveAttribute('aria-expanded', 'true')
    const menu = document.getElementById(button.getAttribute('aria-controls')!)!
    await within(menu).findByRole('link', { name: '登录' })
    expect(
      within(menu)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([origins.blog, origins.secretary, '/news', '/login', '/download'])
    expect(
      within(within(menu).getByRole('list', { name: '下载' })).getByRole('link', {
        name: '我的秘书',
      }),
    ).toHaveAttribute('href', '/download')

    await userEvent.tab()
    await userEvent.keyboard('{Escape}')

    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
    expect(header().queryByRole('link', { name: '博客' })).toBeNull()
  })
})

describe('后台和主页用同一个页眉和页脚', () => {
  it('语言固定为中文：浏览器是英文也用中文，没有语言按钮', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US'])
    render(
      <I18nProvider fixed="zh">
        <Shell>
          <p>正文</p>
        </Shell>
      </I18nProvider>,
    )
    expect(header().getByRole('link', { name: '博客' })).toBeInTheDocument()
    expect(header().queryByRole('button', { name: /English|中文/ })).toBeNull()
    expect(document.documentElement.lang).toBe('zh-CN')
  })
})

describe('下载入口', () => {
  const openDownload = async () => {
    open()
    const button = header().getByRole('button', { name: '下载' })
    await userEvent.click(button)
    return button
  }
  const item = () => header().queryByRole('link', { name: /^我的秘书.*AI 秘书$/ })

  it('下载入口 / 展开出「我的秘书」', async () => {
    const button = await openDownload()
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(item()).toHaveAttribute('href', '/download')
    expect(item()).toHaveTextContent('用说话就能管日程的 AI 秘书')
    expect(document.getElementById(button.getAttribute('aria-controls')!)).toContainElement(item())
  })

  it('下载入口 / 收起：按 Esc，焦点回到「下载」', async () => {
    const button = await openDownload()
    await userEvent.tab()
    expect(item()).toHaveFocus()

    await userEvent.keyboard('{Escape}')

    expect(item()).toBeNull()
    expect(button).toHaveFocus()
  })

  it('下载入口 / 收起：从后退缓存回来', async () => {
    await openDownload()
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    expect(item()).toBeNull()
  })

  it('下载入口 / 收起：点别处', async () => {
    await openDownload()
    await userEvent.click(screen.getByText('正文'))
    expect(item()).toBeNull()
  })

  it('下载入口 / 收起：焦点移到别处，不挡住后面的控件', async () => {
    await openDownload()
    await userEvent.tab()
    await userEvent.tab()
    expect(item()).toBeNull()
  })
})

describe('外观与小屏可访问', () => {
  it('外观与小屏可访问：showcase 外壳在 <html> 上做标记，卸载时去掉', () => {
    const { unmount } = render(
      <I18nProvider>
        <Shell variant="showcase">
          <p>正文</p>
        </Shell>
      </I18nProvider>,
    )
    expect(document.documentElement).toHaveAttribute('data-page', 'showcase')
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
    unmount()
    expect(document.documentElement).not.toHaveAttribute('data-page')
  })

  it('外观与小屏可访问：默认外壳没有标记和页脚', () => {
    open()
    expect(document.documentElement).not.toHaveAttribute('data-page')
    expect(screen.queryByRole('contentinfo')).toBeNull()
  })
})
