import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/routes'
// 路由里这页是懒加载的：先载进来，机器忙的时候第一个用例不会等超时
import '.'
import { detail, item, list, MFA, MISSING, ok, serve, TODO, type Reply } from './testApi'

// 编的编号：查它有没有漏到网址、历史记录和存储里
const ID = '9000001'
const AT = '2027-01-01T03:04:05Z'
const lin = item({ id: ID, nickname: '小林' })

function open(entry = '/admin#users') {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  const router = createMemoryRouter(routes, { initialEntries: [entry] })
  render(<RouterProvider router={router} />)
  return router
}

const row = async (name: string) =>
  (await screen.findByRole('button', { name })).closest('tr') as HTMLElement
const cells = (tr: HTMLElement) =>
  [...tr.children].map((cell) => cell.textContent?.replace(/\s+/g, ' ').trim())
const tab = (name: RegExp) => screen.getByRole('link', { name })

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

describe('后台分两个标签', () => {
  it('两个链接，当前项带 aria-current；刷新停在原处', async () => {
    const calls = serve({ todo: TODO, users: ok(list([lin], { page: 2, total: 51 })) })
    open('/admin#users/2')

    await row('小林')
    expect(tab(/^用户$/)).toHaveAttribute('aria-current', 'page')
    expect(tab(/^总览/)).not.toHaveAttribute('aria-current')
    expect(tab(/^总览/)).toHaveAttribute('href', '/admin')
    const nav = screen.getByRole('navigation', { name: '后台的页面' })
    expect(within(nav).getAllByRole('link')).toHaveLength(2)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('用户')
    expect(calls).toContainEqual({ url: '/api/auth/admin/users?page=2' })
  })

  it('在用户页看件数：总览标签带总数，读屏念得出', async () => {
    const plugin = { name: '喝水打卡', authorName: null, submittedAt: AT, isUpdate: false }
    const todo = ok({
      secretary: {
        status: 'ok',
        plugins: [plugin],
        pluginsTotal: 5,
        reports: [],
        reportsTotal: 0,
      },
      blog: { status: 'not_ready' },
    })
    serve({ todo, users: ok(list([lin])) })
    open()

    await row('小林')
    expect(screen.getByRole('link', { name: '总览 5 件事等你处理' })).toBeInTheDocument()
  })

  it.each([
    ['#users/0', '/api/auth/admin/users?page=1'],
    ['#users/abc', '/api/auth/admin/users?page=1'],
    // 登录服务最多收 6 位
    ['#users/1000000', '/api/auth/admin/users?page=1'],
  ])('手改片段 %s 回第 1 页', async (hash, url) => {
    const calls = serve({ todo: TODO, users: ok(list([lin])) })
    open(`/admin${hash}`)
    await row('小林')
    expect(calls).toContainEqual({ url })
  })

  it.each(['#overview', '#nope'])('旧地址与不认识的片段 %s 显示总览', async (hash) => {
    serve({ todo: TODO })
    open(`/admin${hash}`)
    expect(
      await screen.findByRole('heading', { level: 1, name: '没有要你处理的事' }),
    ).toBeInTheDocument()
    expect(tab(/^总览/)).toHaveAttribute('aria-current', 'page')
  })

  it('用户页点刷新：名单重新取', async () => {
    const calls = serve({
      todo: TODO,
      users: [ok(list([lin])), ok(list([item({ id: ID, nickname: '阿明' })]))],
    })
    open()
    await row('小林')

    await userEvent.click(screen.getByRole('button', { name: '刷新' }))

    expect(await row('阿明')).toBeInTheDocument()
    expect(calls.filter((c) => c.url.includes('/users'))).toHaveLength(2)
    expect(calls.filter((c) => c.url.includes('/todo'))).toHaveLength(2)
  })

  it.each([
    ['在别处退出', MISSING, '页面不存在'],
    ['两步验证没了', MFA, '需要两步验证'],
  ] as [string, Reply, string][])('%s后切到用户：只剩提示', async (_name, reply, heading) => {
    serve({ todo: TODO, users: reply })
    open('/admin')
    await screen.findByRole('heading', { level: 1, name: '没有要你处理的事' })

    await userEvent.click(tab(/^用户$/))

    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /总览/ })).toBeNull()
  })
})

describe('用户页列出每个人的概要', () => {
  it('每一列；总人数', async () => {
    serve({
      todo: TODO,
      users: ok(
        list([
          item({
            id: ID,
            nickname: '小林',
            email: 'ab***@example.com',
            createdAt: '2026-12-04T16:00:00Z', // 北京时间 12-05 零点
            lastSeenAt: '2026-12-31T02:00:00Z',
            secretary: { usage: 'on', activeDays: 20, messages: 64 },
            blog: { publishedPosts: 2, likesAndFavorites: 5 },
          }),
          item({ id: '9000002', nickname: null, secretary: { usage: 'off' }, blog: null }),
          item({ id: '9000003', nickname: '阿明', secretary: { usage: 'none' } }),
          item({ id: '9000004', nickname: 'Luna', secretary: null }),
        ]),
      ),
    })
    open()

    expect(cells(await row('小林'))).toEqual([
      '小林ab***@example.com',
      '2026-12-05',
      '2026-12-31',
      '20 天，64 条消息',
      '2',
      '5',
    ])
    expect(cells(await row('没填昵称')).slice(2)).toEqual(['查不到', '已关闭', '查不到', '查不到'])
    expect(cells(await row('阿明'))[3]).toBe('没有使用记录')
    expect(cells(await row('Luna'))[3]).toBe('查不到')
    expect(screen.getByText('一共 4 人，点名字看这个人的使用习惯')).toBeInTheDocument()
    expect(
      screen.getByText('关掉「使用数据统计」的人，秘书一栏只写「已关闭」。'),
    ).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '用户名单' })).toHaveAttribute('tabindex', '0')
    expect(screen.queryByRole('link', { name: '下一页' })).toBeNull()
  })

  it('上一页下一页是链接', async () => {
    const calls = serve({
      todo: TODO,
      users: [ok(list([lin], { total: 101 })), ok(list([lin], { page: 2, total: 101 }))],
    })
    const router = open()

    const next = await screen.findByRole('link', { name: '下一页' })
    expect(next).toHaveAttribute('href', '/admin#users/2')
    expect(screen.queryByRole('link', { name: '上一页' })).toBeNull()
    expect(screen.getByText('第 1 页，共 3 页')).toBeInTheDocument()
    await userEvent.click(next)

    expect(await screen.findByText('第 2 页，共 3 页')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '上一页' })).toHaveAttribute('href', '/admin#users')
    expect(router.state.location.hash).toBe('#users/2')
    expect(calls.at(-1)).toEqual({ url: '/api/auth/admin/users?page=2' })
  })

  it('超出范围的页给回第 1 页的链接', async () => {
    serve({ todo: TODO, users: ok(list([], { page: 999, total: 3 })) })
    open('/admin#users/999')
    expect(await screen.findByRole('link', { name: '回到第 1 页' })).toHaveAttribute(
      'href',
      '/admin#users',
    )
    expect(screen.getByText('这一页没有人')).toBeInTheDocument()
  })

  it('一个账号也没有', async () => {
    serve({ todo: TODO, users: ok(list([])) })
    open()
    expect(await screen.findByText('还没有注册用户')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('秘书读不出来、博客没接上：各写在自己那一栏，只有一个重试', async () => {
    const broken = list([item({ id: ID, nickname: '小林', secretary: null, blog: null })], {
      secretaryStatus: 'unavailable',
      blogStatus: 'not_ready',
    })
    const calls = serve({ todo: TODO, users: [ok(broken), ok(list([lin]))] })
    open()

    expect(cells(await row('小林')).slice(3)).toEqual(['读不出来', '还没接上', '还没接上'])
    expect(screen.getByText('我的秘书：读不出来')).toBeInTheDocument()
    expect(screen.getByText('博客：还没接上')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: '重试' })).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => expect(screen.queryByText('我的秘书：读不出来')).toBeNull())
    expect(calls.filter((c) => c.url.includes('/users'))).toHaveLength(2)
  })

  it('整页拿不到：暂时打不开和重试，标签还在', async () => {
    serve({ todo: TODO, users: [{ status: 500, body: {} }, ok(list([lin]))] })
    open()
    expect(await screen.findByText('暂时打不开')).toBeInTheDocument()
    expect(tab(/^总览/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(await row('小林')).toBeInTheDocument()
  })

  it('慢的时候超过 1 秒才写正在读取', async () => {
    serve({ todo: TODO, users: 'hang' })
    open()
    await screen.findByRole('link', { name: '用户' })
    expect(screen.queryByText('正在读取')).toBeNull()
    expect(await screen.findByText('正在读取', {}, { timeout: 2000 })).toBeInTheDocument()
  })
})

describe('账号编号不进网址日志和浏览器存储', () => {
  it('点开一个人：编号只在请求正文里；焦点到标题；后退回原页并把焦点还给那一行', async () => {
    const calls = serve({
      todo: TODO,
      users: ok(list([lin], { page: 2, total: 51 })),
      user: ok(detail({ id: ID })),
    })
    const router = open('/admin#users/2')
    await userEvent.click(await screen.findByRole('button', { name: '小林' }))

    const heading = await screen.findByRole('heading', { level: 1, name: '小林' })
    expect(heading).toHaveFocus()
    expect(calls).toContainEqual({ url: '/api/auth/admin/user', body: { id: ID } })
    const leaked = [
      JSON.stringify(router.state.location),
      JSON.stringify(localStorage),
      JSON.stringify(sessionStorage),
      document.documentElement.outerHTML,
      ...calls.map((c) => c.url),
    ]
    for (const text of leaked) expect(text).not.toContain(ID)
    expect(router.state.location.state).toEqual({ detail: true })

    await act(() => router.navigate(-1))

    const back = await screen.findByRole('button', { name: '小林' })
    expect(router.state.location.hash).toBe('#users/2')
    await waitFor(() => expect(back).toHaveFocus())
  })

  it('带着详情标记但内存里没有编号（刷新之后）：显示名单', async () => {
    serve({ todo: TODO, users: ok(list([lin])) })
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    const router = createMemoryRouter(routes, {
      initialEntries: [{ pathname: '/admin', hash: '#users', state: { detail: true } }],
    })
    render(<RouterProvider router={router} />)
    expect(await row('小林')).toBeInTheDocument()
  })

  it('账号已经注销：回名单并说明', async () => {
    serve({
      todo: TODO,
      users: [ok(list([lin])), ok(list([]))],
      user: MISSING,
    })
    open()
    await userEvent.click(await screen.findByRole('button', { name: '小林' }))

    expect(await screen.findByText('这个账号已经不在了')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '小林' })).toBeNull()
  })

  it('查人 404 而名单也 404：是失去了资格', async () => {
    serve({ todo: TODO, users: [ok(list([lin])), MISSING], user: MISSING })
    open()
    await userEvent.click(await screen.findByRole('button', { name: '小林' }))
    expect(await screen.findByRole('heading', { name: '页面不存在' })).toBeInTheDocument()
  })

  it('点 A 返回再点 B：A 的慢回复不显示在 B 下', async () => {
    let releaseA = () => {}
    const slow = new Promise<Reply>((resolve) => {
      releaseA = () => resolve(ok(detail({ id: ID }, { nickname: '甲' })))
    })
    serve({
      todo: TODO,
      users: ok(list([item({ id: ID, nickname: '甲' }), item({ id: '9000002', nickname: '乙' })])),
      user: [slow, ok(detail({ id: '9000002' }, { nickname: '乙' }))],
    })
    const router = open()
    await userEvent.click(await screen.findByRole('button', { name: '甲' }))
    await act(() => router.navigate(-1))
    await userEvent.click(await screen.findByRole('button', { name: '乙' }))
    await screen.findByRole('heading', { level: 1, name: '乙' })

    await act(async () => releaseA())

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('乙')
  })

  it('从后退缓存回到详情：重新查询', async () => {
    const calls = serve({ todo: TODO, users: ok(list([lin])), user: ok(detail({ id: ID })) })
    open()
    await userEvent.click(await screen.findByRole('button', { name: '小林' }))
    await screen.findByRole('heading', { level: 1, name: '小林' })

    act(() => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    })

    expect(document.body.textContent).toBe('')
    await screen.findByRole('heading', { level: 1, name: '小林' })
    expect(calls.filter((c) => c.url.endsWith('/user'))).toHaveLength(2)
  })

  it('从后退缓存回到名单：旧名单不再拿出来', async () => {
    serve({ todo: TODO, users: [ok(list([lin])), new Promise<Reply>(() => {})] })
    open()
    await row('小林')

    act(() => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    })

    await screen.findByRole('link', { name: '用户' })
    expect(screen.queryByRole('button', { name: '小林' })).toBeNull()
  })

  it('昵称里的标签原样当文字', async () => {
    const name = '<img src=x onerror=alert(1)>'
    serve({ todo: TODO, users: ok(list([item({ id: ID, nickname: name })])) })
    open()
    expect(await row(name)).toBeInTheDocument()
    expect(within(screen.getByRole('table')).queryByRole('img')).toBeNull()
    expect(document.querySelector('main img')).toBeNull()
  })
})
