import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../app/routes'
// 路由里这页是懒加载的：先载进来，机器忙的时候第一个用例不会等超时
import '.'

const AT = '2027-01-01T03:04:05Z' // 北京时间 11:04
const REVIEW = 'https://mysecretary.curryxu.com/plugin/market-review'

const plugin = { name: '喝水打卡', authorName: 'Luna', submittedAt: AT, isUpdate: false }
const secretary = {
  status: 'ok',
  plugins: [plugin],
  pluginsTotal: 1,
  reports: [{ name: '英语晨读', count: 2, latestAt: AT }],
  reportsTotal: 1,
}
const blog = {
  status: 'ok',
  posts: [{ id: 'sub-1', title: '部署笔记', penName: '小林', submittedAt: AT, isUpdate: false }],
  postsTotal: 1,
  profiles: [{ penName: '明明', proposedPenName: '阿明的笔记', submittedAt: AT }],
  profilesTotal: 1,
}
const emptySecretary = {
  status: 'ok',
  plugins: [],
  pluginsTotal: 0,
  reports: [],
  reportsTotal: 0,
}
const emptyBlog = { status: 'ok', posts: [], postsTotal: 0, profiles: [], profilesTotal: 0 }

interface Reply {
  status: number
  body?: unknown
}
const owner = (s: unknown = secretary, b: unknown = blog): Reply => ({
  status: 200,
  body: { secretary: s, blog: b },
})
const STRANGER: Reply = { status: 404, body: { statusCode: 404, message: '请求格式不正确' } }
const NO_MFA: Reply = { status: 403, body: { statusCode: 403, mfaRequired: true } }
const DOWN: Reply = { status: 503, body: {} }

const response = ({ status, body }: Reply) => new Response(JSON.stringify(body), { status })

const ANONYMOUS: Reply = { status: 200, body: { status: 'anonymous' } }
/** 账号语言是英文的所有者 */
const ENGLISH_ACCOUNT: Reply = {
  status: 200,
  body: {
    status: 'active',
    owner: true,
    user: {
      id: '1',
      email: 'al***@example.com',
      nickname: '小艾',
      language: 'en',
      createdAt: AT,
      passwordUpdatedAt: null,
      termsAgreedAt: null,
      termsVersion: '2026-12-25',
      totpEnabled: true,
    },
  },
}

const isSessionQuery = (url: unknown) => String(url).endsWith('/auth/session')

/** 页眉的会话查询单独回 */
let sessionReply = ANONYMOUS

/** 每次请求按顺序回复，用完后重复最后一个；返回只记后台请求的替身 */
function serve(...replies: Reply[]) {
  const admin = vi.fn(() =>
    Promise.resolve(response(replies.length > 1 ? replies.shift()! : replies[0])),
  )
  vi.stubGlobal('fetch', (url: string) =>
    isSessionQuery(url) ? Promise.resolve(response(sessionReply)) : admin(),
  )
  return admin
}

/** 手动决定每个请求什么时候回复 */
function hold() {
  const pending: ((reply: Reply) => void)[] = []
  vi.stubGlobal('fetch', (url: string) => {
    if (isSessionQuery(url)) return Promise.resolve(response(sessionReply))
    return new Promise<Response>((resolve) => pending.push((r) => resolve(response(r))))
  })
  return pending
}

function open(language = 'zh-CN') {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  const router = createMemoryRouter(routes, { initialEntries: ['/admin'] })
  render(<RouterProvider router={router} />)
  return router
}

const robots = () => document.head.querySelector('meta[name="robots"]')?.getAttribute('content')
const rows = () => within(screen.getByRole('list', { name: '等我处理' })).getAllByRole('listitem')
const rowOf = (text: RegExp) => rows().find((row) => text.test(row.textContent ?? ''))!

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.title = ''
  sessionReply = ANONYMOUS
  localStorage.clear()
  sessionStorage.clear()
})

describe('别人打开后台页面看到页面不存在', () => {
  it.each([
    ['zh-CN', '页面不存在', '回到主页', 'zh-CN'],
    ['en-US', 'Page not found', 'Back to home', 'en'],
  ])('浏览器 %s', async (language, title, home, lang) => {
    serve(STRANGER)
    open(language)

    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: home })).toHaveAttribute('href', '/')
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(document.body.textContent).toBe(title + home)
    // 标题在内容画出来之后的副作用里设
    await waitFor(() => expect(document.title).toBe(title))
    expect(document.documentElement.lang).toBe(lang)
    expect(document.querySelector('link[href="/404.css"]')).not.toBeNull()
  })

  it('回复到达前正文为空：没有后台字样、加载占位和页眉', async () => {
    const pending = hold()
    open()
    await waitFor(() => expect(pending).toHaveLength(1))

    expect(document.body.textContent).toBe('')
    expect(screen.queryByRole('banner')).toBeNull()
    expect(document.title).toBe('curryxu')

    await act(async () => pending[0](STRANGER))
    expect(await screen.findByRole('heading', { name: '页面不存在' })).toBeInTheDocument()
  })
})

describe('所有者没过两步验证时提示去开启', () => {
  it('写明需要两步验证，链接回到后台；不显示任何事项', async () => {
    serve(NO_MFA)
    open()

    expect(await screen.findByRole('heading', { name: '需要两步验证' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '去完成两步验证' })).toHaveAttribute(
      'href',
      '/login?mfa=1&next=https%3A%2F%2Fcurryxu.com%2Fadmin',
    )
    const main = within(screen.getByRole('main'))
    expect(main.getAllByRole('link')).toHaveLength(1)
    expect(main.queryByRole('list')).toBeNull()
  })
})

describe('后台连不上时如实说明', () => {
  it('503：暂时打不开，不说页面不存在；重试成功后显示清单', async () => {
    const fetch = serve(DOWN, owner())
    open()

    expect(await screen.findByRole('heading', { name: '暂时打不开' })).toBeInTheDocument()
    expect(screen.queryByText('页面不存在')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: '重试' }))

    expect(await screen.findByRole('heading', { name: /要我做的/ })).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})

describe('要我做的列出等待处理的事', () => {
  it('四类各一条：类型、谁、北京时间和总数；浏览器是英文也用中文', async () => {
    serve(owner())
    open('en-US')

    const heading = await screen.findByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('要我做的4')
    expect(rows()).toHaveLength(4)
    expect(rowOf(/部署笔记/)).toHaveTextContent('博客文章小林，新文章，2027-01-01 11:04 提交')
    expect(rowOf(/明明/)).toHaveTextContent('想改笔名：明明 → 阿明的笔记')
    expect(rowOf(/喝水打卡/)).toHaveTextContent('插件上架Luna，新插件，2027-01-01 11:04 提交')
    expect(rowOf(/英语晨读/)).toHaveTextContent('「英语晨读」被反映 2 个问题')
    expect(rowOf(/英语晨读/)).toHaveTextContent('插件问题最近一条 2027-01-01 11:04')
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(document.title).toBe('后台 - curryxu')
    expect(screen.getByText('curryxu.com / 后台')).toBeInTheDocument()
  })

  it('只改简介、更新、没填作者名', async () => {
    serve(
      owner(
        { ...secretary, plugins: [{ ...plugin, authorName: null, isUpdate: true }], reports: [] },
        {
          ...blog,
          posts: [{ ...blog.posts[0], isUpdate: true }],
          profiles: [{ penName: '明明', proposedPenName: '明明', submittedAt: AT }],
        },
      ),
    )
    open()

    await screen.findByRole('heading', { level: 1 })
    expect(rowOf(/部署笔记/)).toHaveTextContent('小林，修改，')
    expect(rowOf(/明明/)).toHaveTextContent('「明明」修改了简介')
    expect(rowOf(/喝水打卡/)).toHaveTextContent('插件上架更新，2027-01-01 11:04 提交')
  })

  it('标题里的标签原样当文字', async () => {
    const name = '<img src=x onerror=alert(1)><script>alert(2)</script>'
    serve(owner({ ...secretary, plugins: [{ ...plugin, name }] }, emptyBlog))
    open()

    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByText(`「${name}」`)).toBeInTheDocument()
    expect(document.querySelector('main img, main script')).toBeNull()
  })

  it('没有要处理的事：没有角标', async () => {
    serve(owner(emptySecretary, emptyBlog))
    open()

    expect(await screen.findByText('没有要处理的事')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^要我做的$/)
    expect(screen.queryByRole('list', { name: '等我处理' })).toBeNull()
  })

  it('超过一页：写还有几条并链到审核页', async () => {
    serve(
      owner(
        {
          ...emptySecretary,
          plugins: Array.from({ length: 50 }, (_, i) => ({ ...plugin, name: `插件${i}` })),
          pluginsTotal: 60,
        },
        emptyBlog,
      ),
    )
    open()

    expect(await screen.findByRole('link', { name: '还有 10 条' })).toHaveAttribute('href', REVIEW)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('要我做的60')
  })
})

describe('处理事项在原站完成', () => {
  it('每条的链接', async () => {
    serve(owner(secretary, { ...blog, commentsTotal: 3 }))
    open()

    await screen.findByRole('heading', { level: 1 })
    const linkOf = (row: RegExp) => within(rowOf(row)).getByRole('link')
    expect(linkOf(/部署笔记/)).toHaveTextContent('去审核')
    expect(linkOf(/部署笔记/)).toHaveAttribute(
      'href',
      'https://blog.curryxu.com/write/admin/review?id=sub-1',
    )
    expect(linkOf(/明明/)).toHaveAttribute('href', 'https://blog.curryxu.com/write/admin')
    expect(linkOf(/喝水打卡/)).toHaveAttribute('href', REVIEW)
    expect(linkOf(/英语晨读/)).toHaveTextContent('去看看')
    expect(linkOf(/英语晨读/)).toHaveAttribute('href', REVIEW)
    expect(linkOf(/3 条评论/)).toHaveAttribute('href', 'https://blog.curryxu.com/write/comments')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('要我做的7')
    expect(screen.queryByText('博客开放评论以后才有')).toBeNull()
    expect(screen.getByRole('link', { name: '打开' })).toHaveAttribute(
      'href',
      'https://github.com/CurryXuXiaoGang/mysecretary/issues',
    )
  })

  it('评论功能还没有', async () => {
    serve(owner())
    open()
    expect(await screen.findByText('博客开放评论以后才有')).toBeInTheDocument()
  })

  it('处理完点刷新，那一条没有了，总数少 1', async () => {
    serve(owner(), owner({ ...secretary, plugins: [], pluginsTotal: 0 }))
    open()

    await screen.findByRole('heading', { level: 1 })
    await userEvent.click(screen.getByRole('button', { name: '刷新' }))

    await waitFor(() => expect(screen.queryByText('「喝水打卡」')).toBeNull())
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('要我做的3')
  })

  it('连点两次刷新，先发的回复后到也盖不掉后发的', async () => {
    const pending = hold()
    open()
    await waitFor(() => expect(pending).toHaveLength(1))
    await act(async () => pending[0](owner()))
    const refresh = await screen.findByRole('button', { name: '刷新' })

    fireEvent.click(refresh)
    fireEvent.click(refresh)
    await act(async () => pending[2](owner(emptySecretary, emptyBlog)))
    await act(async () => pending[1](owner()))

    expect(screen.getByText('没有要处理的事')).toBeInTheDocument()
  })

  it('在别处退出后刷新：清单收起来', async () => {
    serve(owner(), STRANGER)
    open()

    await screen.findByRole('heading', { level: 1 })
    await userEvent.click(screen.getByRole('button', { name: '刷新' }))

    expect(await screen.findByRole('heading', { name: '页面不存在' })).toBeInTheDocument()
    expect(screen.queryByText(/部署笔记/)).toBeNull()
  })

  it('从后退缓存回来：先收起旧清单，再重新查', async () => {
    const pending = hold()
    open()
    await waitFor(() => expect(pending).toHaveLength(1))
    await act(async () => pending[0](owner()))
    await screen.findByRole('heading', { level: 1 })

    act(() => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    })

    expect(document.body.textContent).toBe('')
    expect(pending).toHaveLength(2)
  })
})

describe('一个站出问题只影响它那一块', () => {
  it('读不出来：另一个站照常列出，有重试，不说没有要处理的事', async () => {
    const fetch = serve(owner({ status: 'unavailable' }), owner())
    open()

    expect(await screen.findByText('我的秘书：读不出来')).toBeInTheDocument()
    expect(screen.getByText(/部署笔记/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '重试' }))

    await waitFor(() => expect(screen.queryByText('我的秘书：读不出来')).toBeNull())
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('还没接上：没有重试', async () => {
    serve(owner(secretary, { status: 'not_ready' }))
    open()

    expect(await screen.findByText('博客：还没接上')).toBeInTheDocument()
    expect(screen.getByText('「喝水打卡」')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '重试' })).toBeNull()
  })

  it('两块都没接上也不说没有要处理的事', async () => {
    serve(owner({ status: 'not_ready' }, { status: 'not_ready' }))
    open()

    await screen.findByText('博客：还没接上')
    expect(screen.queryByText('没有要处理的事')).toBeNull()
    expect(screen.queryByRole('list', { name: '等我处理' })).toBeNull()
  })
})

describe('后台不进导航与搜索', () => {
  it.each([
    ['别人', STRANGER],
    ['所有者', owner()],
  ])('%s打开有 noindex，离开后没有', async (_name, reply) => {
    serve(reply)
    const router = open()

    await screen.findByRole('heading', { level: 1 })
    expect(robots()).toBe('noindex')

    await act(() => router.navigate('/'))
    expect(robots()).toBeUndefined()
  })
})

const chrome = () => [
  screen.queryByRole('banner'),
  screen.queryByRole('contentinfo'),
  screen.queryByRole('link', { name: '跳到正文' }),
]

describe('后台和主页用同一个页眉和页脚', () => {
  it('电脑与手机：账号和浏览器都是英文，页眉仍是中文且没有语言按钮', async () => {
    sessionReply = ENGLISH_ACCOUNT
    serve(owner())
    const router = open('en-US')

    const header = within(await screen.findByRole('banner'))
    // 会话答复到了、账号语言记下以后再看
    await waitFor(() => expect(header.getByRole('link', { name: '账号' })).toBeInTheDocument())
    expect(header.getByRole('link', { name: '博客' })).toBeInTheDocument()
    expect(header.getByRole('button', { name: '下载' })).toBeInTheDocument()
    expect(header.queryByRole('button', { name: /English|中文/ })).toBeNull()
    expect(screen.getByRole('contentinfo')).toHaveTextContent('回到顶部')
    expect(screen.getByRole('link', { name: '跳到正文' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(document.documentElement).toHaveAttribute('data-page', 'showcase')
    expect(document.documentElement).toHaveAttribute('data-wide')

    await act(() => router.navigate('/'))
    expect(document.documentElement).not.toHaveAttribute('data-wide')
  })

  it('两步验证提示也有页眉和页脚', async () => {
    serve(NO_MFA)
    open()

    await screen.findByRole('heading', { name: '需要两步验证' })
    for (const part of chrome()) expect(part).not.toBeNull()
    expect(document.documentElement).toHaveAttribute('data-wide')
  })

  it.each([
    ['别人', STRANGER, '页面不存在'],
    ['连不上', DOWN, '暂时打不开'],
  ])('身份确认之前与别人：%s没有页眉', async (_name, reply, title) => {
    serve(reply)
    open()

    await screen.findByRole('heading', { name: title })
    expect(chrome()).toEqual([null, null, null])
    expect(document.documentElement).not.toHaveAttribute('data-page')
    expect(document.documentElement).not.toHaveAttribute('data-wide')
  })

  it('身份确认之前与别人：回复到达前没有页眉', async () => {
    const pending = hold()
    open()
    await waitFor(() => expect(pending).toHaveLength(1))

    expect(chrome()).toEqual([null, null, null])
  })

  it('清单看过以后刷新失败：页眉收起', async () => {
    serve(owner(), DOWN)
    open()

    await userEvent.click(await screen.findByRole('button', { name: '刷新' }))

    await screen.findByRole('heading', { name: '暂时打不开' })
    expect(chrome()).toEqual([null, null, null])
    expect(document.documentElement).not.toHaveAttribute('data-wide')
  })
})
