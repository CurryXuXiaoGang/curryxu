import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/routes'
// 路由里这页是懒加载的：先载进来，机器忙的时候第一个用例不会等超时
import '.'
import { MFA, MISSING, ok, serve, TODO, type Reply } from './testApi'

const DAY = 86_400_000
const dates = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    new Date(Date.parse('2026-12-31') - (n - 1 - i) * DAY).toISOString().slice(0, 10),
  )

function overview(days = 30, over: Record<string, unknown> = {}) {
  return {
    from: dates(days)[0],
    to: '2026-12-31',
    users: { total: 23, new: 6 },
    secretary: {
      status: 'ok',
      activeYesterday: 9,
      active7d: 14,
      retention7d: { kept: 4, cohort: 6 },
      daily: dates(days).map((date) => ({ date, users: 5 })),
      actions: [{ label: '聊天', users: 13 }],
      hours: [{ weekday: 1, hour: 8, users: 3 }],
    },
    blog: {
      status: 'ok',
      daily: dates(days).map((date) => ({ date, views: 2 })),
      since: '2026-01-01',
      views: days * 2,
      topPosts: [{ title: '部署笔记', views: 412 }],
    },
    ...over,
  }
}

const SECRETARY = overview().secretary
const BLOG = overview().blog

function open(...replies: Reply[]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  const calls = serve({ todo: TODO, overview: replies })
  const router = createMemoryRouter(routes, { initialEntries: ['/admin#overview'] })
  render(<RouterProvider router={router} />)
  return calls
}

const kpi = (name: string) => screen.getByText(name, { selector: 'dt' }).parentElement!.textContent!
const card = (title: string) =>
  screen.getByRole('heading', { level: 2, name: title }).closest('section') as HTMLElement
const range = (days: number) => screen.getByRole('button', { name: `近 ${days} 天` })
const TITLES = [
  '秘书：每天多少人用',
  '博客：每天多少次阅读',
  '秘书：大家最常做什么（人数）',
  '博客：读得最多的文章（累计阅读）',
  '秘书：大家几点在用',
]

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('概况页给出全体数字', () => {
  it('缺省 30 天；四个数字和五张图', async () => {
    const calls = open(ok(overview()))
    await screen.findByRole('heading', { level: 2, name: TITLES[0] })

    expect(calls).toContainEqual({ url: '/api/auth/admin/overview?days=30' })
    expect(screen.getByRole('link', { name: '概况' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('概况')
    expect([7, 30, 90].map((d) => range(d).getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
      'false',
    ])
    expect(kpi('注册用户')).toBe('注册用户23这 30 天新增 6 人')
    expect(kpi('秘书昨天在用')).toBe('秘书昨天在用9近 7 天 14 人')
    expect(kpi('秘书第 7 天还在用')).toBe('秘书第 7 天还在用4 / 6这 30 天第一次用的人')
    expect(kpi('博客阅读')).toBe('博客阅读60这 30 天')
    for (const title of TITLES) expect(card(title)).toBeInTheDocument()
    expect(card(TITLES[2])).toHaveTextContent(
      '看复盘、语音输入只有手机 App 有记录，网页上用的不算。',
    )
    expect(screen.queryByText(/开始记/)).toBeNull()
  })

  it('换范围：数字和折线换掉，累计的文章不变', async () => {
    const calls = open(ok(overview()), ok(overview(7)))
    await screen.findByRole('heading', { level: 2, name: TITLES[0] })
    const posts = card(TITLES[3]).textContent

    await userEvent.click(range(7))

    await waitFor(() => expect(kpi('注册用户')).toContain('这 7 天'))
    expect(calls.at(-1)).toEqual({ url: '/api/auth/admin/overview?days=7' })
    expect(range(7)).toHaveAttribute('aria-pressed', 'true')
    for (const title of TITLES.slice(0, 2)) {
      expect(within(card(title)).getAllByRole('row')).toHaveLength(8)
    }
    expect(card(TITLES[3]).textContent).toBe(posts)
  })

  it('连点只认最后一次', async () => {
    let release = () => {}
    const slow = new Promise<Reply>((resolve) => {
      release = () => resolve(ok(overview(90)))
    })
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    serve({ todo: TODO, overview: [ok(overview()), slow, ok(overview(7))] })
    render(
      <RouterProvider
        router={createMemoryRouter(routes, { initialEntries: ['/admin#overview'] })}
      />,
    )
    await screen.findByRole('heading', { level: 2, name: TITLES[0] })

    await userEvent.click(range(90))
    await userEvent.click(range(7))
    await waitFor(() => expect(kpi('注册用户')).toContain('这 7 天'))
    await act(async () => release())

    expect(kpi('注册用户')).toContain('这 7 天')
  })

  it('没有可算留存的人', async () => {
    const secretary = { ...SECRETARY, retention7d: { kept: 0, cohort: 0 } }
    open(ok(overview(30, { secretary })))
    await screen.findByRole('heading', { level: 2, name: TITLES[0] })
    expect(kpi('秘书第 7 天还在用')).toContain('还没有数')
    expect(screen.queryByText('0 / 0')).toBeNull()
  })

  it('没有人用过：两处各用一句话，不画空图', async () => {
    const secretary = { ...SECRETARY, actions: [], hours: [] }
    open(ok(overview(30, { secretary })))
    await screen.findByRole('heading', { level: 2, name: TITLES[0] })
    for (const title of [TITLES[2], TITLES[4]]) {
      expect(card(title)).toHaveTextContent('这段时间没有使用记录')
      expect(within(card(title)).queryByRole('table')).toBeNull()
    }
  })

  it('一篇公开的文章也没有', async () => {
    open(ok(overview(30, { blog: { ...BLOG, topPosts: [] } })))
    await screen.findByRole('heading', { level: 2, name: TITLES[0] })
    expect(card(TITLES[3])).toHaveTextContent('还没有公开的文章')
  })
})

describe('博客每天阅读从开始记的那天画起', () => {
  it('中途开始：写从哪天起', async () => {
    const blog = {
      ...BLOG,
      since: '2026-12-22',
      daily: dates(10).map((date) => ({ date, views: 1 })),
      views: 10,
    }
    open(ok(overview(30, { blog })))
    await screen.findByRole('heading', { level: 2, name: TITLES[1] })
    expect(card(TITLES[1])).toHaveTextContent('2026-12-22 开始记')
    expect(within(card(TITLES[1])).getAllByRole('row')).toHaveLength(11)
    expect(kpi('博客阅读')).toBe('博客阅读10从 2026-12-22 起')
  })

  it.each([
    ['今天刚开始', '2027-01-01'],
    ['还没开始记', null],
  ])('%s：不画图，不写 0', async (_name, since) => {
    open(ok(overview(30, { blog: { ...BLOG, since, daily: [], views: 0 } })))
    await screen.findByRole('heading', { level: 2, name: TITLES[1] })
    expect(card(TITLES[1])).toHaveTextContent('还没有可以画的一天')
    expect(within(card(TITLES[1])).queryByRole('table')).toBeNull()
    expect(kpi('博客阅读')).toContain('还没有数')
    expect(card(TITLES[1]).textContent!.includes('开始记')).toBe(since !== null)
  })
})

describe('统计页一个站出问题只影响它那一部分', () => {
  it('博客没接上、秘书正常：没有重试，不写 0', async () => {
    open(ok(overview(30, { blog: { status: 'not_ready' } })))
    await screen.findByText('博客：还没接上')
    expect(kpi('博客阅读')).toBe('博客阅读还没接上')
    expect(kpi('秘书昨天在用')).toContain('9')
    expect(screen.queryByRole('heading', { name: TITLES[1] })).toBeNull()
    expect(screen.queryByRole('button', { name: '重试' })).toBeNull()
  })

  it('秘书读不出来：两个数字写状态，重试重新查', async () => {
    const calls = open(ok(overview(30, { secretary: { status: 'unavailable' } })), ok(overview()))
    await screen.findByText('我的秘书：读不出来')
    expect(kpi('秘书昨天在用')).toBe('秘书昨天在用读不出来')
    expect(kpi('秘书第 7 天还在用')).toBe('秘书第 7 天还在用读不出来')
    expect(card(TITLES[1])).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '重试' }))

    await screen.findByRole('heading', { level: 2, name: TITLES[0] })
    expect(calls.filter((c) => c.url.includes('overview'))).toHaveLength(2)
  })

  it('整页拿不到：暂时打不开，范围和标签还在', async () => {
    open({ status: 500, body: {} }, ok(overview()))
    await screen.findByText('暂时打不开')
    expect(range(30)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByRole('heading', { level: 2, name: TITLES[0] })).toBeInTheDocument()
  })

  it.each([
    ['别处退出', MISSING, '页面不存在'],
    ['两步验证没了', MFA, '需要两步验证'],
  ] as [string, Reply, string][])('%s：只剩提示', async (_name, reply, heading) => {
    open(ok(overview()), reply)
    await screen.findByRole('heading', { level: 2, name: TITLES[0] })
    await userEvent.click(range(7))
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
    expect(screen.queryByText('23')).toBeNull()
  })
})
