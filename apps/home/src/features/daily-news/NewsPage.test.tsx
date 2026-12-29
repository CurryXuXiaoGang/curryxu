import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/routes'
import { DAYS, INDEX } from './fixtures'

const ZH_SECTIONS = ['重点新闻', 'GitHub 趋势', 'Hacker News 热议', '今日洞察']

/** 返回 undefined 时照常用 fixtures；nth 是这个文件第几次被请求 */
type Respond = (name: string, nth: number) => Promise<Response> | undefined

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }))
const later = (ms: number, body: unknown) =>
  new Promise<Response>((resolve) =>
    setTimeout(() => resolve(new Response(JSON.stringify(body))), ms),
  )

function open(path = '/news', language = 'zh-CN', respond?: Respond) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  const requests: string[] = []
  apiRequests = []
  signals = {}
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    // 页眉的账号入口自己查一次登录状态，单独记；requests 只数早报数据
    if (url.startsWith('/api')) {
      apiRequests.push(url)
      return json({ status: 'anonymous' })
    }
    requests.push(url)
    signals[url] = init.signal!
    const name = url.match(/^\/daily\/(.+)\.json$/)?.[1] ?? ''
    const custom = respond?.(name, requests.filter((r) => r === url).length)
    if (custom) return custom
    const body = name === 'index' ? INDEX : DAYS[name]
    return body ? json(body) : json('', 500)
  })
  router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return requests
}

let router: ReturnType<typeof createMemoryRouter>
let signals: Record<string, AbortSignal>
let apiRequests: string[]
const go = (path: string) => act(() => router.navigate(path))
/** 只假掉超时用的计时器：读响应正文要靠真实的事件循环 */
const fakeClock = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
const tick = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
    for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve))
  })
const loaded = () => screen.findByRole('heading', { level: 2, name: /重点新闻|Top stories/ })
const h2s = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
const main = () => screen.getByRole('main')
const bodies = () => Array.from(main().querySelectorAll('[lang="zh-CN"]'), (el) => el.textContent)
/** 日期栏里显示的日期（下拉里也有同样的字，不能按文字找） */
const shownDate = () => main().querySelector('time')?.textContent
const precedes = (a: Node, b: Node) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

// 页面是懒加载的：先把模块载入，用例里的等待时间不用包含首次编译
beforeAll(async () => {
  await import('../../features/daily-news')
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('早报公开阅读', () => {
  it('访客阅读：显示最新一期正文，/api 请求只有页眉查询登录状态', async () => {
    const requests = open()
    await loaded()
    expect(screen.getByText('某开源数据库发布新版本')).toBeInTheDocument()
    expect(requests).toEqual(['/daily/index.json', '/daily/2026-12-27.json'])
    expect(apiRequests).toEqual(['/api/auth/session'])
  })
})

describe('早报内容与版式', () => {
  it('四部分齐全：说明、日期、AI 标识排在部分之前，页末注明开源项目', async () => {
    open()
    const first = await loaded()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const order = [
      screen.getByRole('heading', { level: 1, name: '每日 AI 新闻' }),
      screen.getByText('每天从 300 多个来源里，用 AI 挑出最值得看的几条。'),
      main().querySelector('time')!,
      screen.getByText('内容由 AI 生成，请以原文为准。'),
      first,
    ]
    order.slice(1).forEach((node, i) => expect(precedes(order[i], node)).toBe(true))
    expect(h2s()).toEqual(ZH_SECTIONS)
    const source = screen.getByRole('link', { name: 'AI Daily' })
    expect(source).toHaveAttribute('href', 'https://github.com/YeeKal/ai-daily')
    expect(source.parentElement).toHaveTextContent('基于开源项目 AI Daily。')
    expect(precedes(screen.getByRole('heading', { name: '今日洞察' }), source)).toBe(true)
  })

  it('某部分为空：没有 Hacker News 标题，其余部分照常', async () => {
    open('/news?date=2026-12-26')
    await loaded()
    expect(shownDate()).toBe('2026-12-26')
    expect(h2s()).toEqual(['重点新闻', 'GitHub 趋势', '今日洞察'])
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('某条新闻没有评论总结：该条下面不出现「讨论总结」之类的标题或提示', async () => {
    open()
    await loaded()
    const item = screen.getByRole('heading', { level: 3, name: '一个只用纯文本的待办方法' })
    const after: string[] = []
    for (let el = item.nextElementSibling; el; el = el.nextElementSibling) {
      after.push(el.textContent ?? '')
    }
    expect(after.join('')).toContain('内容总结')
    expect(after.join('')).not.toContain('讨论总结')
    expect(after.join('')).not.toContain('HN 关注点')
    expect(main().textContent?.match(/讨论总结/g)).toHaveLength(1)
  })
})

describe('页面语言', () => {
  it('英文界面：页面文字是英文，正文与中文界面逐字相同且声明为 zh-CN', async () => {
    open()
    await loaded()
    const zh = bodies()
    expect(zh).toHaveLength(4)
    cleanup()

    open('/news', 'en-US')
    await loaded()
    expect(screen.getByRole('heading', { level: 1, name: 'Daily AI News' })).toBeInTheDocument()
    expect(document.title).toBe('Daily AI News - curryxu')
    expect(screen.getByText(/more than 300 sources/)).toHaveTextContent(
      'Every day, AI picks the few most worth reading from more than 300 sources.',
    )
    expect(
      screen.getByText('AI-generated content. Check the original sources.'),
    ).toBeInTheDocument()
    expect(h2s()).toEqual(['Top stories', 'GitHub trending', 'Hacker News', 'Insights'])
    expect(screen.getByRole('link', { name: 'AI Daily' }).parentElement).toHaveTextContent(
      'Built on the open-source project AI Daily.',
    )
    expect(bodies()).toEqual(zh)
  })

  it('阅读中切换语言：页面文字换语言，仍停在所看的那一期，不重新读取', async () => {
    const requests = open('/news?date=2026-12-26')
    await loaded()
    const before = bodies()
    await userEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Top stories' })).toBeInTheDocument()
    expect(shownDate()).toBe('2026-12-26')
    expect(bodies()).toEqual(before)
    expect(requests).toEqual(['/daily/index.json', '/daily/2026-12-26.json'])
  })
})

const INDEX_URL = '/daily/index.json'
const day = (date: string) => `/daily/${date}.json`
const failure = () => screen.findByRole('alert')
const retry = () => userEvent.click(screen.getByRole('button', { name: '重试' }))

describe('加载与读取失败', () => {
  it('读取慢：第 1 秒后出现加载占位，数据返回后占位消失、显示早报', async () => {
    fakeClock()
    open('/news', 'zh-CN', (name) => (name === 'index' ? undefined : later(3000, DAYS[name])))
    // 先让日期列表读完，当日文件的请求才发出
    await tick(0)
    await tick(999)
    expect(screen.queryByRole('status')).toBeNull()
    await tick(1)
    expect(screen.getByRole('status')).toHaveTextContent('加载中…')
    await tick(2000)
    expect(screen.queryByRole('status')).toBeNull()
    expect(shownDate()).toBe('2026-12-27')
  })

  it('读取慢：两步各不到 1 秒、合计超过时，占位按整次读取计时', async () => {
    fakeClock()
    open('/news', 'zh-CN', (name) => later(700, name === 'index' ? INDEX : DAYS[name]))
    await tick(700)
    await tick(300)
    expect(screen.getByRole('status')).toBeInTheDocument()
    await tick(400)
    expect(screen.queryByRole('status')).toBeNull()
    expect(shownDate()).toBe('2026-12-27')
  })

  it('失败后重试：当日早报第一次 500，点「重试」只重读这一天，焦点回到标题', async () => {
    const requests = open('/news', 'zh-CN', (name, nth) =>
      name === '2026-12-27' && nth === 1 ? json('', 500) : undefined,
    )
    expect(await failure()).toHaveTextContent('早报没有读取到')
    await retry()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    await loaded()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button', { name: '重试' })).toBeNull()
    expect(requests).toEqual([INDEX_URL, day('2026-12-27'), day('2026-12-27')])
  })

  it('失败后重试：日期列表第一次 500，重试后显示最新一期', async () => {
    const requests = open('/news', 'zh-CN', (name, nth) =>
      name === 'index' && nth === 1 ? json('', 500) : undefined,
    )
    await failure()
    await retry()
    await loaded()
    expect(requests).toEqual([INDEX_URL, INDEX_URL, day('2026-12-27')])
  })

  it('失败后重试：某日失败时仍可换别的期，不重读日期列表；换日期不带着上一期的正文', async () => {
    let fail = () => {}
    const requests = open('/news', 'zh-CN', (name) =>
      name === '2026-12-26'
        ? new Promise((resolve) => {
            fail = () => resolve(new Response('', { status: 500 }))
          })
        : undefined,
    )
    await loaded()
    await go('/news?date=2026-12-26')
    expect(main().querySelector('article')).toBeNull()
    await act(async () => fail())
    expect(await failure()).toHaveTextContent('早报没有读取到')
    expect(main().querySelector('article')).toBeNull()
    await userEvent.selectOptions(pastIssues(), '2026-12-27')
    expect(screen.queryByRole('alert')).toBeNull()
    await loaded()
    expect(requests.filter((url) => url === INDEX_URL)).toHaveLength(1)
  })

  it('失败后重试：离开失败的那天再回来，重新读取时不沿用旧的失败提示', async () => {
    open('/news?date=2026-12-26', 'zh-CN', (name, nth) => {
      if (name === '2026-12-26') return nth === 1 ? json('', 500) : new Promise(() => {})
      return name === '2026-12-27' ? new Promise(() => {}) : undefined
    })
    await failure()
    await go('/news?date=2026-12-27')
    await go('/news?date=2026-12-26')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('换了日期之后才到的上一天响应，不改变当前显示', async () => {
    let arrive = () => {}
    const requests = open('/news?date=2026-12-26', 'zh-CN', (name) =>
      name === '2026-12-26'
        ? new Promise((resolve) => {
            arrive = () => resolve(new Response(JSON.stringify(DAYS[name])))
          })
        : undefined,
    )
    // 上一天的请求已经发出，arrive 才是它的应答
    await vi.waitFor(() => expect(requests).toContain(day('2026-12-26')))
    await go('/news?date=2026-12-27')
    await loaded()
    const shown = bodies()
    await act(async () => {
      arrive()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(shownDate()).toBe('2026-12-27')
    expect(bodies()).toEqual(shown)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it.each([
    ['日期列表', 'index'],
    ['日文件', '2026-12-27'],
  ])('内容无法识别：%s不是约定格式时显示失败提示，页眉页脚照常', async (_, broken) => {
    open('/news', 'zh-CN', (name) => (name === broken ? json({}) : undefined))
    expect(await failure()).toHaveTextContent('早报没有读取到')
    expect(screen.getByRole('button', { name: '重试' })).toBeInTheDocument()
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('读取慢、失败后重试：英文界面的占位与失败文字是英文', async () => {
    fakeClock()
    open('/news', 'en-US', () => later(2000, {}))
    await tick(1000)
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    await tick(1000)
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load the digest.")
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('缺期与当天未发布', () => {
  it.each([
    ['zh-CN', '还没有早报'],
    ['en-US', 'No digests yet.'],
  ])('一期都没有：显示空列表文字（%s）', async (language, message) => {
    const requests = open('/news', language, () => json({ version: 1, dates: [] }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    expect(requests).toEqual([INDEX_URL])
  })
})

describe('早报按不可信内容显示', () => {
  it('没见过的写法与宽表格：英文界面下表格区域名仍是中文部分标题', async () => {
    const wide = '| a | b | c | d |\n| - | - | - | - |\n| 1 | 2 | 3 | 4 |'
    open('/news', 'en-US', (name) =>
      name === '2026-12-27'
        ? json({ ...(DAYS[name] as object), sections: { github: wide } })
        : undefined,
    )
    expect(await screen.findByRole('region', { name: 'GitHub 趋势表格 1' })).toBeInTheDocument()
  })
})

const pastIssues = () => screen.getByRole('combobox', { name: '往期' })
const pager = (name: string) => screen.getByRole('link', { name })
const THREE = ['2026-12-27', '2026-12-26', '2026-12-25']
const digestOf = (date: string) => ({
  ...(DAYS['2026-12-26'] as object),
  date,
  sections: { rss: `### ${date} 的新闻` },
})
const threeDays: Respond = (name) =>
  name === 'index' ? json({ version: 1, dates: THREE }) : json(digestOf(name))

describe('翻看往期', () => {
  it('上一期与浏览器后退：地址带 date，后退回到最新一期', async () => {
    open()
    await loaded()
    expect(pager('上一期')).toHaveAttribute('href', '/news?date=2026-12-26')
    await userEvent.click(pager('上一期'))
    await screen.findByText('某浏览器更新了标签页分组')
    expect(shownDate()).toBe('2026-12-26')
    expect(router.state.location.search).toBe('?date=2026-12-26')
    await act(() => router.navigate(-1))
    await screen.findByText('某开源数据库发布新版本')
    expect(shownDate()).toBe('2026-12-27')
  })

  it('两端：最早一期的「上一期」不是链接且不可用，「下一期」可用；焦点不丢', async () => {
    open()
    await loaded()
    await userEvent.click(pager('上一期'))
    const previous = pager('上一期')
    expect(previous).toHaveAttribute('aria-disabled', 'true')
    expect(previous).not.toHaveAttribute('href')
    expect(previous).toHaveFocus()
    expect(pager('下一期')).toHaveAttribute('href', '/news?date=2026-12-27')
    expect(pager('下一期')).not.toHaveAttribute('aria-disabled')
    await userEvent.click(previous)
    expect(router.state.location.search).toBe('?date=2026-12-26')
  })

  it('两端：最新一期的「下一期」不可用', async () => {
    open()
    await loaded()
    expect(pager('下一期')).toHaveAttribute('aria-disabled', 'true')
    expect(pager('下一期')).not.toHaveAttribute('href')
  })

  it('翻看往期：日期列表每天一项，选择后地址带该日期', async () => {
    open('/news', 'zh-CN', threeDays)
    await loaded()
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(THREE)
    expect(pastIssues()).toHaveValue('2026-12-27')
    await userEvent.selectOptions(pastIssues(), '2026-12-25')
    expect(router.state.location.search).toBe('?date=2026-12-25')
    expect(await screen.findByText('2026-12-25 的新闻')).toBeInTheDocument()
    expect(pastIssues()).toHaveValue('2026-12-25')
    expect(pastIssues()).toHaveFocus()
  })

  it('翻看往期：快速连点时晚到的上一期响应被放弃，不盖掉后选的日期', async () => {
    let arrive = () => {}
    open('/news', 'zh-CN', (name) =>
      name === '2026-12-26'
        ? new Promise((resolve) => {
            arrive = () => resolve(new Response(JSON.stringify(digestOf(name))))
          })
        : threeDays(name, 1),
    )
    await loaded()
    await userEvent.click(pager('上一期'))
    // 读取中：日期是新的，上一期的正文不能留着
    expect(shownDate()).toBe('2026-12-26')
    expect(main().querySelector('article')).toBeNull()
    await userEvent.click(pager('上一期'))
    expect(signals[day('2026-12-26')].aborted).toBe(true)
    await screen.findByText('2026-12-25 的新闻')
    await act(async () => {
      arrive()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(shownDate()).toBe('2026-12-25')
    expect(screen.queryByText('2026-12-26 的新闻')).toBeNull()
  })

  it('翻看往期、页面语言：英文界面的翻页与日期列表文字', async () => {
    open('/news', 'en-US')
    await loaded()
    expect(pager('Previous issue')).toBeInTheDocument()
    expect(pager('Next issue')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Past issues' })).toBeInTheDocument()
  })
})

describe('翻看往期：同一天重发', () => {
  it('同一天重发：再次打开只显示后一份内容，日期列表里该日只有一项', async () => {
    let body = '重发之前的正文'
    const serve: Respond = (name) =>
      name === 'index'
        ? json({ version: 1, dates: ['2026-12-27'] })
        : json({ ...(DAYS['2026-12-27'] as object), sections: { rss: body } })
    open('/news', 'zh-CN', serve)
    expect(await screen.findByText('重发之前的正文')).toBeInTheDocument()
    cleanup()

    body = '重发之后的正文'
    open('/news', 'zh-CN', serve)
    expect(await screen.findByText('重发之后的正文')).toBeInTheDocument()
    expect(screen.queryByText('重发之前的正文')).toBeNull()
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['2026-12-27'])
  })
})

describe('翻看往期：读屏播报', () => {
  it('上一期与浏览器后退：日期栏的日期是常驻的 polite 区域，正文不是', async () => {
    open()
    await loaded()
    const date = main().querySelector('time')!
    expect(date).toHaveAttribute('aria-live', 'polite')
    await userEvent.click(pager('上一期'))
    expect(date).toBeInTheDocument()
    expect(date).toHaveTextContent('2026-12-26')
    await loaded()
    expect(main().querySelector('article')!.closest('[aria-live]')).toBeNull()
  })

  it('指定日期没有早报：提示写进事先就在的 polite 区域', async () => {
    let answer = () => {}
    open('/news?date=2026-12-26', 'zh-CN', (name) =>
      name === '2026-12-26'
        ? new Promise((resolve) => {
            answer = () => resolve(new Response('', { status: 403 }))
          })
        : undefined,
    )
    await vi.waitFor(() => expect(signals[day('2026-12-26')]).toBeDefined())
    const region = main().querySelector('div[aria-live="polite"]')!
    expect(region).toBeEmptyDOMElement()
    await act(async () => answer())
    await vi.waitFor(() => expect(region).toHaveTextContent('这一天没有早报'))
  })
})

describe('缺期与当天未发布：指定日期与当天', () => {
  it.each([
    ['zh-CN', '这一天没有早报', '查看最新一期'],
    ['en-US', 'There is no digest for this date.', 'Read the latest issue'],
  ])('指定日期没有早报：明说并给出最新一期链接（%s）', async (language, message, link) => {
    const requests = open('/news?date=2026-12-19', language)
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: link })).toHaveAttribute('href', '/news')
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(requests).toEqual([INDEX_URL])
  })

  it('指定日期没有早报：不是日期的参数同样处理', async () => {
    const requests = open('/news?date=abc')
    await screen.findByText('这一天没有早报')
    expect(requests).toEqual([INDEX_URL])
  })

  it('指定日期没有早报：「查看最新一期」整页重新打开，日期列表重新读取', async () => {
    open('/news?date=2026-12-27', 'zh-CN', (name) =>
      name === '2026-12-27' ? json('', 403) : undefined,
    )
    await screen.findByText('这一天没有早报')
    let handledInPage: boolean | undefined
    // 页面内跳转会拦下点击；没拦下就由浏览器整页打开。jsdom 不会跳转，这里挡掉
    window.addEventListener(
      'click',
      (event) => {
        handledInPage = event.defaultPrevented
        event.preventDefault()
      },
      { once: true },
    )
    await userEvent.click(screen.getByRole('link', { name: '查看最新一期' }))
    expect(handledInPage).toBe(false)
  })

  it.each([403, 404])('撤下一期：列表里的日期但日文件 %i，显示没有早报', async (status) => {
    open('/news?date=2026-12-26', 'zh-CN', (name) =>
      name === '2026-12-26' ? json('', status) : undefined,
    )
    expect(await screen.findByText('这一天没有早报')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '查看最新一期' })).toHaveAttribute('href', '/news')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    expect(pastIssues()).toHaveValue('2026-12-26')
  })

  // 北京时间 2026-12-28 07:00
  const at7am = () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-27T23:00:00Z'))
  }

  it.each([
    ['/news', 'zh-CN', '今天的早报还没发布'],
    ['/news?date=', 'zh-CN', '今天的早报还没发布'],
    ['/news', 'en-US', "Today's digest isn't out yet."],
  ])('当天还没有：%s 注明尚未发布并显示最新一期（%s）', async (path, language, message) => {
    at7am()
    open(path, language)
    await loaded()
    expect(screen.getByText(message)).toBeInTheDocument()
    expect(shownDate()).toBe('2026-12-27')
  })

  it('当天还没有：带 date 查看时不注明', async () => {
    at7am()
    open('/news?date=2026-12-27')
    await loaded()
    expect(screen.queryByText('今天的早报还没发布')).toBeNull()
  })

  it('当天还没有：最新一期就是当天时不注明', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-27T01:00:00Z'))
    open()
    await loaded()
    expect(screen.queryByText('今天的早报还没发布')).toBeNull()
  })
})
