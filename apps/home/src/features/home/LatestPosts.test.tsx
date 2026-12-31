import { act, render, screen, within } from '@testing-library/react'
import { StrictMode } from 'react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { LatestPosts } from './LatestPosts'

const post = (n: number, extra: object = {}) => ({
  title: `标题 ${n}`,
  summary: `摘要 ${n}`,
  coverImageUrl: 'https://blog.curryxu.com/cover.png',
  url: `https://blog.curryxu.com/posts/p${n}/`,
  publishedAt: '2026-12-27T17:30:00Z',
  ...extra,
})

function blog(...items: object[]) {
  const fetchSpy = vi.fn(async () => Response.json({ items }))
  vi.stubGlobal('fetch', fetchSpy)
  return fetchSpy
}

function open(preferred = 'zh-CN') {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([preferred])
  return render(
    <I18nProvider>
      <SwitchLang to="en" />
      <LatestPosts />
    </I18nProvider>,
  )
}

const region = (name = '最近的文章') => within(screen.getByRole('region', { name }))
const cards = () => region().findAllByRole('link')

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('最近的文章列表', () => {
  it('三篇：按返回顺序每篇一个格子', async () => {
    blog(post(1), post(2), post(3))
    open()
    const links = await cards()
    expect(links.map((a) => a.getAttribute('href'))).toEqual(
      [1, 2, 3].map((n) => `https://blog.curryxu.com/posts/p${n}/`),
    )
    expect(region().getAllByRole('listitem')).toHaveLength(3)
  })

  it('一篇：只有一个格子，没有占位格子', async () => {
    blog(post(1))
    open()
    expect(await cards()).toHaveLength(1)
    expect(region().getAllByRole('listitem')).toHaveLength(1)
    expect(region().queryByText('文章即将上线')).toBeNull()
  })
})

describe('向博客取文章', () => {
  it.each([
    ['zh-CN', 'zh'],
    ['en-US', 'en'],
  ])('请求带界面语言：%s', async (preferred, lang) => {
    const fetchSpy = blog(post(1))
    open(preferred)
    await screen.findByRole('link')
    expect(fetchSpy).toHaveBeenCalledWith(
      `https://blog.curryxu.com/api/v1/posts?language=${lang}&page_size=3`,
      expect.anything(),
    )
  })
})

describe('文章格子内容', () => {
  it('日期与链接：整格是一个链接，在当前标签页打开', async () => {
    blog(post(1))
    open()
    const [link] = await cards()
    const card = within(link)
    expect(card.getByRole('heading', { level: 3, name: '标题 1' })).toBeInTheDocument()
    expect(card.getByText('摘要 1')).toBeInTheDocument()
    expect(card.getByText('2026-12-28').tagName).toBe('TIME')
    expect(link).not.toHaveAttribute('target')
  })

  it('空摘要没有摘要行', async () => {
    blog(post(1, { summary: '' }))
    open()
    const [link] = await cards()
    expect(link.querySelectorAll('p')).toHaveLength(0)
  })

  it('有封面地址或标签文字：没有图片，文字原样显示', async () => {
    blog(post(1, { title: '<b>x</b>' }))
    open()
    const [link] = await cards()
    expect(within(link).getByRole('heading', { name: '<b>x</b>' })).toBeInTheDocument()
    expect(link.querySelector('img, b')).toBeNull()
  })
})

describe('还没有文章', () => {
  it.each([
    ['zh-CN', '最近的文章', '文章即将上线', '第一篇写好后，会出现在这里'],
    ['en-US', 'Latest posts', 'Posts coming soon', 'The first one will show up here'],
  ])('空列表：%s', async (preferred, name, title, hint) => {
    blog()
    open(preferred)
    expect(await region(name).findByText(title)).toBeInTheDocument()
    expect(region(name).getByText(hint)).toBeInTheDocument()
    expect(region(name).queryByRole('link')).toBeNull()
    expect(region(name).queryByRole('button')).toBeNull()
    expect(region(name).queryByRole('alert')).toBeNull()
  })
})

const skeletons = () => document.querySelectorAll('[data-skeleton]')
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
/** 一直不答复，直到请求被中止 */
const silent = () =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (_: string, init: RequestInit) =>
        new Promise((_, reject) =>
          init.signal!.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))),
        ),
    ),
  )
const spyWarn = () => vi.spyOn(console, 'warn').mockImplementation(() => {})
const placeholder = () => region().queryByText('文章即将上线')

describe('等待博客时', () => {
  it('慢于一秒：第 1 秒前只有标题和空位，之后出现 3 个骨架格子', async () => {
    vi.useFakeTimers()
    silent()
    open()
    await tick(999)
    expect(skeletons()).toHaveLength(0)
    expect(placeholder()).toBeNull()
    await tick(1)
    expect(skeletons()).toHaveLength(3)
    expect(region().queryByRole('listitem')).toBeNull()
  })

  it('一直不答复：8 秒后换成占位两句，警告一次', async () => {
    vi.useFakeTimers()
    const warn = spyWarn()
    silent()
    open()
    await tick(7999)
    expect(placeholder()).toBeNull()
    await tick(1)
    expect(placeholder()).toBeInTheDocument()
    expect(region().getByText('第一篇写好后，会出现在这里')).toBeInTheDocument()
    expect(skeletons()).toHaveLength(0)
    expect(warn.mock.calls).toEqual([['最近的文章没取到：超时']])
  })
})

describe('取不到文章时', () => {
  it.each([
    ['博客报错', '状态码 500', async () => new Response(null, { status: 500 })],
    ['返回的是网页', '格式不对', async () => new Response('<!doctype html>')],
    ['被拦下', '网络或被拦', async () => Promise.reject(new TypeError('Failed to fetch'))],
    [
      '指向别处的地址',
      '格式不对',
      async () => Response.json({ items: [post(1, { url: 'https://evil.test/a' })] }),
    ],
  ])('%s：占位两句、没有按钮和链接，警告一次', async (_, reason, fetchImpl) => {
    const warn = spyWarn()
    vi.stubGlobal('fetch', vi.fn(fetchImpl))
    open()
    expect(await region().findByText('文章即将上线')).toBeInTheDocument()
    expect(region().queryByRole('link')).toBeNull()
    expect(region().queryByRole('button')).toBeNull()
    expect(region().queryByRole('alert')).toBeNull()
    expect(warn.mock.calls).toEqual([[`最近的文章没取到：${reason}`]])
  })

  it('空列表不警告', async () => {
    const warn = spyWarn()
    blog()
    open()
    await region().findByText('文章即将上线')
    expect(warn).not.toHaveBeenCalled()
  })

  it('离开页面时请求被取消，不警告', async () => {
    const warn = spyWarn()
    silent()
    const view = open()
    view.unmount()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(warn).not.toHaveBeenCalled()
  })

  it('StrictMode 下重跑 effect 也只警告一次', async () => {
    const warn = spyWarn()
    vi.useFakeTimers()
    silent()
    render(
      <StrictMode>
        <I18nProvider>
          <LatestPosts />
        </I18nProvider>
      </StrictMode>,
    )
    await tick(8000)
    expect(warn).toHaveBeenCalledTimes(1)
  })
})

const pageshow = (persisted: boolean) =>
  act(() => {
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }))
  })

/** 每次请求都停着，由用例决定何时、给什么 */
function manual() {
  const calls: { signal: AbortSignal; answer(...items: object[]): void; fail(): void }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (_: string, init: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          init.signal!.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))
          calls.push({
            signal: init.signal!,
            answer: (...items) => resolve(Response.json({ items })),
            fail: () => reject(new TypeError('Failed to fetch')),
          })
        }),
    ),
  )
  return calls
}
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))
const titles = () =>
  region()
    .queryAllByRole('heading', { level: 3 })
    .map((h) => h.textContent)

describe('下线文章从首页消失', () => {
  async function shown() {
    const calls = manual()
    open()
    calls[0].answer(post(1), post(2))
    await settle()
    expect(titles()).toEqual(['标题 1', '标题 2'])
    return calls
  }

  it('从后退缓存恢复时重取，得到前保留旧内容', async () => {
    const calls = await shown()
    await pageshow(true)
    expect(calls).toHaveLength(2)
    expect(titles()).toEqual(['标题 1', '标题 2'])
    expect(skeletons()).toHaveLength(0)
    calls[1].answer(post(2))
    await settle()
    expect(titles()).toEqual(['标题 2'])
  })

  it('返回时重取失败：换成占位两句，警告一次', async () => {
    const warn = spyWarn()
    const calls = await shown()
    await pageshow(true)
    calls[1].fail()
    await settle()
    expect(placeholder()).toBeInTheDocument()
    expect(titles()).toEqual([])
    expect(warn.mock.calls).toEqual([['最近的文章没取到：网络或被拦']])
  })

  it('普通的 pageshow 不重取', async () => {
    const calls = await shown()
    await pageshow(false)
    expect(calls).toHaveLength(1)
  })

  it('上一次还没答复就重取：旧请求取消，它的结果不盖掉新的', async () => {
    const warn = spyWarn()
    const calls = manual()
    open()
    await pageshow(true)
    expect(calls[0].signal.aborted).toBe(true)
    calls[1].answer(post(2))
    calls[0].answer(post(1))
    await settle()
    expect(titles()).toEqual(['标题 2'])
    expect(warn).not.toHaveBeenCalled()
  })

  it('离开页面时取消重取', async () => {
    const calls = manual()
    const view = open()
    await pageshow(true)
    view.unmount()
    expect(calls[1].signal.aborted).toBe(true)
  })
})

describe('英文界面的文章', () => {
  it('英文页：标题旁注明中文，原文声明为 zh-CN', async () => {
    blog(post(1))
    open('en-US')
    const posts = region('Latest posts')
    expect(await posts.findByRole('heading', { level: 3, name: '标题 1' })).toHaveAttribute(
      'lang',
      'zh-CN',
    )
    expect(posts.getByText('摘要 1')).toHaveAttribute('lang', 'zh-CN')
    expect(posts.getByText('Written in Chinese')).toBeInTheDocument()
    expect(posts.getByRole('heading', { level: 2 })).toHaveTextContent(/^Latest posts$/)
  })

  it('英文页的注明在等待时就在', () => {
    silent()
    open('en-US')
    expect(screen.getByText('Written in Chinese')).toBeInTheDocument()
  })

  it('中文页没有这句', async () => {
    blog(post(1))
    open()
    await cards()
    expect(screen.queryByText('Written in Chinese')).toBeNull()
  })

  it('切换语言不再请求，文章仍在', async () => {
    const fetchSpy = blog(post(1))
    open()
    await cards()
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    expect(screen.getByText('Written in Chinese')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '标题 1' })).toBeInTheDocument()
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('请求还在路上时切换语言：不重发，结果不丢', async () => {
    const calls = manual()
    open()
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    expect(calls).toHaveLength(1)
    calls[0].answer(post(1))
    await settle()
    expect(screen.getByRole('heading', { level: 3, name: '标题 1' })).toBeInTheDocument()
  })
})
