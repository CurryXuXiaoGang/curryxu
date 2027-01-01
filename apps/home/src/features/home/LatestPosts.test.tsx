import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { StrictMode } from 'react'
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
      <SwitchLang to="zh" />
      <SwitchLang to="en" />
      <LatestPosts />
    </I18nProvider>,
  )
}

const region = (name = '最近的文章') => within(screen.getByRole('region', { name }))
const cards = () => region().findAllByRole('link')

afterEach(() => {
  sessionStorage.clear()
  localStorage.clear()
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
      `https://blog.curryxu.com/api/v1/posts?author=curry&language=${lang}&page_size=3`,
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
  const calls: {
    url: string
    signal: AbortSignal
    answer(...items: object[]): void
    fail(): void
  }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (url: string, init: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          init.signal!.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))
          calls.push({
            url,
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

  it('恢复时在途的请求立刻取消：渲染前到达的旧答复不算数', async () => {
    const calls = manual()
    open()
    await act(async () => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
      // React 还没重新渲染：这时到达的答复也不能记下
      expect(calls[0].signal.aborted).toBe(true)
      calls[0].answer(post(1))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(titles()).toEqual([])
    expect(calls).toHaveLength(2)
    calls[1].answer(post(2))
    await settle()
    expect(titles()).toEqual(['标题 2'])
  })

  it('离开页面时取消重取', async () => {
    const calls = manual()
    const view = open()
    await pageshow(true)
    view.unmount()
    expect(calls[1].signal.aborted).toBe(true)
  })
})

// 作者资料开着时站长文章的样子
const author = { name: 'Curry', handle: 'curry' }
const en = (n: number) =>
  post(n, { title: `Title ${n}`, summary: `Summary ${n}`, language: 'en', author })
const zh = (n: number) => post(n, { language: 'zh', author })

/** 按请求带的语言答复 */
function bilingual(lists: { zh?: object[]; en?: object[] }) {
  const fetchSpy = vi.fn(async (url: string) => {
    const lang = new URL(url).searchParams.get('language') as 'zh' | 'en'
    return Response.json({ items: lists[lang] ?? [] })
  })
  vi.stubGlobal('fetch', fetchSpy)
  return fetchSpy
}

// fireEvent 而不是 userEvent：假计时器下后者会卡住
const switchTo = (lang: 'zh' | 'en') =>
  fireEvent.click(screen.getByRole('button', { name: `切换到 ${lang}` }))
const asked = (calls: { url: string }[]) =>
  calls.map((call) => new URL(call.url).searchParams.get('language'))
/** 页面上现有的文章标题；区块名跟着界面语言变 */
const shownTitles = () => screen.queryAllByRole('heading', { level: 3 }).map((h) => h.textContent)
const notes = () =>
  screen.queryAllByText(/^(Written in Chinese|英文文章)$/).map((n) => n.textContent)

describe('文章按界面语言列出', () => {
  it.each([
    ['zh-CN', '最近的文章', '标题 1', 'zh-CN'],
    ['en-US', 'Latest posts', 'Title 1', 'en'],
  ])('两种界面各列各的：%s', async (preferred, name, title, htmlLang) => {
    bilingual({ zh: [zh(1)], en: [en(1)] })
    open(preferred)
    const heading = await region(name).findByRole('heading', { level: 3 })
    expect(heading).toHaveTextContent(title)
    expect(heading).toHaveAttribute('lang', htmlLang)
    expect(region(name).getByText(/^(摘要|Summary) 1$/)).toHaveAttribute('lang', htmlLang)
    expect(notes()).toEqual([])
    expect(region(name).getByRole('heading', { level: 2 })).toHaveTextContent(
      new RegExp(`^${name}$`),
    )
  })
})

describe('没有本语言文章时列另一种', () => {
  it('英文界面只有中文文章：注明 Written in Chinese', async () => {
    bilingual({ zh: [zh(1), zh(2), zh(3)] })
    open('en-US')
    expect(await screen.findByText('Written in Chinese')).toBeInTheDocument()
    expect(shownTitles()).toEqual(['标题 1', '标题 2', '标题 3'])
    for (const heading of screen.getAllByRole('heading', { level: 3 })) {
      expect(heading).toHaveAttribute('lang', 'zh-CN')
    }
  })

  it('中文界面只有英文文章：注明「英文文章」', async () => {
    bilingual({ en: [en(1)] })
    open()
    expect(await screen.findByText('英文文章')).toBeInTheDocument()
    expect(shownTitles()).toEqual(['Title 1'])
    expect(screen.getByRole('heading', { level: 3 })).toHaveAttribute('lang', 'en')
  })

  it.each([
    ['zh-CN', []],
    ['en-US', ['Written in Chinese']],
  ])('旧博客接口：%s 只请求一次', async (preferred, expected) => {
    const fetchSpy = blog(post(1), post(2), post(3))
    open(preferred)
    await screen.findAllByRole('link')
    await settle()
    expect(shownTitles()).toEqual(['标题 1', '标题 2', '标题 3'])
    expect(notes()).toEqual(expected)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it.each(['zh-CN', 'en-US'])('等待、0 篇、取不到没有注明：%s', async (preferred) => {
    spyWarn()
    const calls = manual()
    open(preferred)
    expect(notes()).toEqual([])
    calls[0].answer()
    await settle()
    for (const index of [1, 2, 3]) {
      calls[index].answer()
      await settle()
    }
    expect(screen.getByText(/^(文章即将上线|Posts coming soon)$/)).toBeInTheDocument()
    expect(notes()).toEqual([])
    await pageshow(true)
    calls[4].fail()
    await settle()
    expect(notes()).toEqual([])
  })
})

describe('切换语言换文章', () => {
  it('切过去再切回来：旧文章立即消失，1 秒后出骨架；切回来不再请求', async () => {
    vi.useFakeTimers()
    const calls = manual()
    open()
    calls[0].answer(zh(1))
    await tick(1500)

    switchTo('en')
    expect(shownTitles()).toEqual([])
    await tick(999)
    expect(skeletons()).toHaveLength(0)
    await tick(1)
    expect(skeletons()).toHaveLength(3)
    calls[1].answer(en(1))
    await tick(0)
    expect(shownTitles()).toEqual(['Title 1'])

    switchTo('zh')
    expect(shownTitles()).toEqual(['标题 1'])
    switchTo('en')
    expect(shownTitles()).toEqual(['Title 1'])
    expect(asked(calls)).toEqual(['zh', 'en'])
  })

  it('等待中切换语言：新语言的等待从头计 1 秒', async () => {
    vi.useFakeTimers()
    manual()
    open()
    await tick(1500)
    expect(skeletons()).toHaveLength(3)
    switchTo('en')
    await tick(999)
    expect(skeletons()).toHaveLength(0)
    await tick(1)
    expect(skeletons()).toHaveLength(3)
  })

  it('马上切回来：英文请求取消，晚到的答复不盖掉中文列表，没有警告', async () => {
    const warn = spyWarn()
    const calls = manual()
    open()
    calls[0].answer(zh(1))
    await settle()
    switchTo('en')
    switchTo('zh')
    expect(calls[1].signal.aborted).toBe(true)
    calls[1].answer(en(1))
    await settle()
    expect(shownTitles()).toEqual(['标题 1'])
    expect(asked(calls)).toEqual(['zh', 'en'])
    expect(warn).not.toHaveBeenCalled()
  })

  it('回退结果记给两种语言：切到中文不再请求', async () => {
    const fetchSpy = bilingual({ zh: [zh(1)] })
    open('en-US')
    await screen.findByText('Written in Chinese')
    switchTo('zh')
    await settle()
    expect(shownTitles()).toEqual(['标题 1'])
    expect(notes()).toEqual([])
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  it('作者资料关着时切换语言：列英文文章，而不是手里的中文', async () => {
    const lists = { zh: [post(1)], en: [post(2, { title: 'Title 2', language: 'en' })] }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const query = new URL(url).searchParams
        const items = query.has('author') ? [] : lists[query.get('language') as 'zh' | 'en']
        return Response.json({ items })
      }),
    )
    open()
    await screen.findByText('标题 1')
    switchTo('en')
    expect(await screen.findByText('Title 2')).toBeInTheDocument()
    expect(shownTitles()).toEqual(['Title 2'])
    expect(notes()).toEqual([])
  })

  it('两种都空记给两种语言：切换不再请求', async () => {
    const fetchSpy = blog()
    open()
    await screen.findByText('文章即将上线')
    switchTo('en')
    expect(screen.getByText('Posts coming soon')).toBeInTheDocument()
    expect(fetchSpy).toHaveBeenCalledTimes(4)
  })

  it('失败后切回来不重试', async () => {
    const warn = spyWarn()
    const calls = manual()
    open()
    calls[0].fail()
    await settle()
    switchTo('en')
    calls[1].answer(en(1))
    await settle()
    switchTo('zh')
    await settle()
    expect(screen.getByText('文章即将上线')).toBeInTheDocument()
    expect(asked(calls)).toEqual(['zh', 'en'])
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('博客只有中文：切到英文直接用已取到的中文并注明，切回不再请求', async () => {
    const calls = manual()
    open()
    calls[0].answer(zh(1))
    await settle()
    switchTo('en')
    calls[1].answer()
    await settle()
    expect(shownTitles()).toEqual(['标题 1'])
    expect(notes()).toEqual(['Written in Chinese'])
    switchTo('zh')
    await settle()
    expect(shownTitles()).toEqual(['标题 1'])
    expect(asked(calls)).toEqual(['zh', 'en'])
  })

  it('另一种语言之前没取到：本语言为空时照旧请求一次', async () => {
    spyWarn()
    const calls = manual()
    open()
    calls[0].fail()
    await settle()
    switchTo('en')
    calls[1].answer()
    await settle()
    expect(asked(calls)).toEqual(['zh', 'en', 'zh'])
  })

  it('从后退缓存恢复后不复用恢复前取到的另一种语言', async () => {
    const calls = manual()
    open()
    calls[0].answer(zh(1))
    await settle()
    await pageshow(true)
    // 重取还没答复就切走
    switchTo('en')
    calls[2].answer()
    await settle()
    expect(shownTitles()).toEqual([])
    expect(asked(calls)).toEqual(['zh', 'zh', 'en', 'zh'])
  })

  it('账号语言在打开后才到：列表跟着换', async () => {
    const calls = manual()
    open()
    // 登录用户的账号语言经 I18nProvider 换界面语言，与点按钮走同一个 lang
    switchTo('en')
    expect(calls[0].signal.aborted).toBe(true)
    calls[1].answer(en(1))
    await settle()
    expect(shownTitles()).toEqual(['Title 1'])
  })
})

describe('下线文章从首页消失 / 恢复后的另一种语言', () => {
  /** 两种语言都看过，停在中文 */
  async function bothSeen() {
    const calls = manual()
    open()
    calls[0].answer(zh(1))
    await settle()
    switchTo('en')
    calls[1].answer(en(1), en(2))
    await settle()
    switchTo('zh')
    return calls
  }

  it('返回后再切换语言：重新请求，下线的不出现', async () => {
    const calls = await bothSeen()
    await pageshow(true)
    calls[2].answer(zh(1))
    await settle()
    switchTo('en')
    expect(shownTitles()).toEqual([])
    expect(asked(calls)).toEqual(['zh', 'en', 'zh', 'en'])
    calls[3].answer(en(1))
    await settle()
    expect(shownTitles()).toEqual(['Title 1'])
  })

  it('恢复后答复前切走再切回：不出现恢复前的标题', async () => {
    const calls = await bothSeen()
    await pageshow(true)
    expect(shownTitles()).toEqual(['标题 1'])
    switchTo('en')
    expect(shownTitles()).toEqual([])
    switchTo('zh')
    expect(shownTitles()).toEqual([])
    expect(asked(calls)).toEqual(['zh', 'en', 'zh', 'en', 'zh'])
  })

  it('恢复时语言也变了：旧标题不在，也不拿没确认的另一种', async () => {
    const calls = await bothSeen()
    // 别的页面里改过语言
    sessionStorage.setItem('visitLang', 'en')
    await pageshow(true)
    expect(screen.getByRole('region', { name: 'Latest posts' })).toBeInTheDocument()
    expect(shownTitles()).toEqual([])
    const last = calls.at(-1)!
    expect(asked([last])).toEqual(['en'])
    expect(last.signal.aborted).toBe(false)
    last.answer(en(2))
    await settle()
    expect(shownTitles()).toEqual(['Title 2'])
  })
})
