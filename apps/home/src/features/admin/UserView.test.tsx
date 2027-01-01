import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/routes'
// 路由里这页是懒加载的：先载进来，机器忙的时候第一个用例不会等超时
import '.'
import { detail, item, list, MISSING, ok, serve, TODO, usage, type Reply } from './testApi'

const ID = '9000001'

async function openUser(...user: Reply[]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  const calls = serve({
    todo: TODO,
    users: ok(list([item({ id: ID, nickname: '小林' })])),
    user: user.length === 0 ? MISSING : user,
  })
  const router = createMemoryRouter(routes, { initialEntries: ['/admin#users'] })
  render(<RouterProvider router={router} />)
  await userEvent.click(await screen.findByRole('button', { name: '小林' }))
  return { router, calls }
}

const section = (name: string) =>
  screen.getByRole('heading', { level: 2, name }).closest('section') as HTMLElement
const pairs = (within_: HTMLElement) =>
  [...within_.querySelectorAll('dt')].map(
    (dt) => `${dt.textContent}=${dt.nextElementSibling?.textContent}`,
  )

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('一个用户页给出习惯和操作记录', () => {
  it('账号、习惯、操作记录和博客', async () => {
    await openUser(
      ok(
        detail(
          { id: ID },
          { createdAt: '2026-12-05T01:00:00Z', lastSeenAt: '2026-12-31T01:00:00Z' },
        ),
      ),
    )

    await screen.findByRole('heading', { level: 1, name: '小林' })
    expect(screen.getByText('li***@example.com')).toBeInTheDocument()
    expect(screen.getByText('2026-12-05 注册，最近登录 2026-12-31')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← 所有用户' })).toHaveAttribute('href', '/admin#users')

    const note = '只有「做了什么」，没有「写了什么」：看不到聊天内容、任务名字和笔记。'
    expect(screen.getByText(note)).toBeInTheDocument()
    const actions = section('最常做什么（近 30 天次数）')
    // 和样图一样，常做的事和使用习惯排在一组里（宽屏并排）
    expect(actions.closest('[data-pair]')).toContainElement(section('使用习惯'))
    expect(within(actions).getAllByRole('listitem')[0]).toHaveTextContent('聊天64 次')
    expect(actions).toHaveTextContent('看复盘只有手机 App 有记录，网页上看的不算。')
    expect(pairs(section('使用习惯'))).toEqual([
      '常用时间=7 点、8 点、21 点',
      '用什么打开=安卓 App 12 次、iOS App 0 次、网页 3 次',
      '怎么说话=打字 45 条、语音 19 条',
      '每周用几天=5 天',
      '装了=每日 AI 新闻，另外 2 个插件',
    ])
    const steps = section('最近 7 天做了什么')
    expect(
      within(steps)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['2027-01-01', '2026-12-31'])
    expect(
      within(steps)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['11:04打开了 App', '08:12发了一条消息（打字，21 到 100 个字）', '23:30<img src=x>'])
    expect(document.querySelector('main img')).toBeNull()
    expect(screen.queryByText('只列最近 200 步')).toBeNull()
    expect(pairs(section('博客'))).toEqual([
      '笔名=小林笔记',
      '公开文章=2 篇',
      '点赞和收藏=5 次',
      '发布时间=2026-12-20 10:00',
      '等审核的提交时间=没有',
    ])
  })

  it('几个时间各占一行，不从日期中间折开', async () => {
    const user = detail({ id: ID })
    user.blog.published = [{ at: '2026-12-20T02:00:00Z' }, { at: '2026-12-11T12:30:00Z' }]
    await openUser(ok(user))
    await screen.findByRole('heading', { level: 1, name: '小林' })
    expect(pairs(section('博客'))).toContain('发布时间=2026-12-20 10:00\n2026-12-11 20:30')
  })

  it('超过 200 步写只列最近 200 步', async () => {
    await openUser(ok(detail({ id: ID }, {}, { ...usage, stepsTruncated: true })))
    expect(await screen.findByText('只列最近 200 步')).toBeInTheDocument()
  })

  it('有开关但什么都没有的人：不画空图，不写 0 天以外的假话', async () => {
    await openUser(
      ok(
        detail(
          { id: ID },
          {},
          {
            ...usage,
            actions: [],
            commonHours: [],
            platforms: { android: 0, ios: 0, web: 0 },
            inputs: { text: 0, voice: 0 },
            daysPerWeek: 0,
            plugins: { builtin: [], others: 0 },
            steps: [],
          },
        ),
      ),
    )
    expect(await screen.findByText('这段时间没有使用记录')).toBeInTheDocument()
    expect(screen.getByText('最近 7 天没有操作记录')).toBeInTheDocument()
    expect(pairs(section('使用习惯'))).toContain('常用时间=还看不出来')
    expect(pairs(section('使用习惯'))).toContain('装了=没装插件')
  })

  it('没有使用记录', async () => {
    await openUser(ok(detail({ id: ID }, { lastSeenAt: null }, { usage: 'none' })))
    await screen.findByRole('heading', { level: 1, name: '小林' })
    expect(screen.getByText(/最近登录查不到/)).toBeInTheDocument()
    expect(section('我的秘书')).toHaveTextContent('我的秘书没有使用记录')
    expect(screen.queryByRole('heading', { name: '使用习惯' })).toBeNull()
  })

  it('一个站读不出来只影响那一块，重试重新查', async () => {
    const broken = { ...detail({ id: ID }), secretary: { status: 'unavailable' } }
    const { calls } = await openUser(ok(broken), ok(detail({ id: ID })))
    await screen.findByRole('heading', { level: 1, name: '小林' })
    expect(section('我的秘书')).toHaveTextContent('读不出来')
    expect(pairs(section('博客'))).toContain('公开文章=2 篇')

    await userEvent.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => expect(screen.queryByText('读不出来')).toBeNull())
    expect(calls.filter((c) => c.url.endsWith('/user'))).toHaveLength(2)
  })

  it('整页拿不到：暂时打不开，重试', async () => {
    await openUser({ status: 500, body: {} }, ok(detail({ id: ID })))
    expect(await screen.findByText('暂时打不开')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← 所有用户' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByRole('heading', { level: 1, name: '小林' })).toBeInTheDocument()
  })
})

describe('关掉使用统计的人秘书部分只写已关闭', () => {
  it('接口多给了字段也只写已关闭', async () => {
    await openUser(ok(detail({ id: ID }, {}, { ...usage, usage: 'off' })))
    await screen.findByRole('heading', { level: 1, name: '小林' })
    expect(section('我的秘书').textContent).toBe('我的秘书已关闭')
    for (const name of ['使用习惯', '最近 7 天做了什么', '最常做什么（近 30 天次数）']) {
      expect(screen.queryByRole('heading', { name })).toBeNull()
    }
    expect(within(screen.getByRole('main')).queryByText(/每日 AI 新闻/)).toBeNull()
    expect(section('博客')).toBeInTheDocument()
  })
})
