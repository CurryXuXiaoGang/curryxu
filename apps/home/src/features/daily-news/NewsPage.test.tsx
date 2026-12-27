import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/routes'
import { DAYS, INDEX } from './fixtures'

const ZH_SECTIONS = ['重点新闻', 'GitHub 趋势', 'Hacker News 热议', '今日洞察']

function open(path = '/news', language = 'zh-CN') {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  const requests: string[] = []
  vi.stubGlobal('fetch', (url: string) => {
    requests.push(url)
    const name = url.match(/^\/daily\/(.+)\.json$/)?.[1] ?? ''
    const body = name === 'index' ? INDEX : DAYS[name]
    return Promise.resolve(
      new Response(body ? JSON.stringify(body) : '', { status: body ? 200 : 500 }),
    )
  })
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />)
  return requests
}

const loaded = () => screen.findByRole('heading', { level: 2, name: /重点新闻|Top stories/ })
const h2s = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
const main = () => screen.getByRole('main')
const bodies = () => Array.from(main().querySelectorAll('[lang="zh-CN"]'), (el) => el.textContent)
const precedes = (a: Node, b: Node) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('早报公开阅读', () => {
  it('访客阅读：显示最新一期正文，不发出任何 /api 请求', async () => {
    const requests = open()
    await loaded()
    expect(screen.getByText('某开源数据库发布新版本')).toBeInTheDocument()
    expect(requests).toEqual(['/daily/index.json', '/daily/2026-12-27.json'])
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
      screen.getByText('2026-12-27'),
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
    expect(screen.getByText('2026-12-26')).toBeInTheDocument()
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

  it('指定日期没有早报：不请求日期列表之外的日文件', async () => {
    const requests = open('/news?date=2026-12-19')
    await screen.findByRole('heading', { level: 1 })
    await vi.waitFor(() => expect(requests).toContain('/daily/index.json'))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(requests).toEqual(['/daily/index.json'])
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
    expect(screen.getByText('2026-12-26')).toBeInTheDocument()
    expect(bodies()).toEqual(before)
    expect(requests).toEqual(['/daily/index.json', '/daily/2026-12-26.json'])
  })
})
