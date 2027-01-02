import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
  vi.stubGlobal('fetch', (url: string) => {
    if (isSessionQuery(url)) return Promise.resolve(response(sessionReply))
    // 回复队列只给清单用；统计一直不回
    return url.endsWith('/todo') ? admin() : new Promise<Response>(() => {})
  })
  return admin
}

/** 手动决定每个请求什么时候回复 */
function hold() {
  const pending: ((reply: Reply) => void)[] = []
  vi.stubGlobal('fetch', (url: string) => {
    if (isSessionQuery(url)) return Promise.resolve(response(sessionReply))
    // 只手动放清单的回复；统计一直不回
    if (!url.endsWith('/todo')) return new Promise<Response>(() => {})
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
const rows = () =>
  screen
    .getAllByRole('list', { name: /的待处理$/ })
    .flatMap((list) => within(list).getAllByRole('listitem'))
const panel = (name: string) =>
  screen.getByRole('heading', { level: 2, name }).closest('section') as HTMLElement
const title = () => screen.getByRole('heading', { level: 1 })
const verdict = () => title().parentElement!.querySelector('p')!.textContent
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

    expect(await screen.findByRole('heading', { name: /件事等你处理/ })).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})

describe('总览列出等待处理的事', () => {
  // 清单里的时间是今年的不写年份，「今年」按北京时间算
  beforeEach(() => {
    vi.setSystemTime(new Date('2027-01-02T03:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('四类各一条：类型、谁、北京时间；浏览器是英文也用中文', async () => {
    serve(owner())
    open('en-US')

    await screen.findByRole('heading', { level: 1, name: '有 4 件事等你处理' })
    expect(rows()).toHaveLength(4)
    expect(rowOf(/部署笔记/)).toHaveTextContent('新文章小林，01-01 11:04 提交')
    expect(rowOf(/明明/)).toHaveTextContent('想改笔名：明明 → 阿明的笔记')
    expect(rowOf(/喝水打卡/)).toHaveTextContent('新插件Luna，01-01 11:04 送审')
    expect(rowOf(/英语晨读/)).toHaveTextContent('「英语晨读」被反映 2 个问题')
    expect(rowOf(/英语晨读/)).toHaveTextContent('插件问题最近一条 01-01 11:04')
    // 标题在内容画出来之后的副作用里设
    await waitFor(() => expect(document.title).toBe('后台 - curryxu'))
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(screen.queryByText('curryxu.com / 后台')).toBeNull()
    expect(screen.queryByText(/点「去审核」会打开/)).toBeNull()
    expect(screen.queryByRole('heading', { name: '其他入口' })).toBeNull()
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
    expect(rowOf(/部署笔记/)).toHaveTextContent('修改小林，01-01 11:04 提交')
    expect(rowOf(/明明/)).toHaveTextContent('「明明」修改了简介')
    expect(rowOf(/明明/)).toHaveTextContent('简介01-01 11:04 提交')
    expect(rowOf(/喝水打卡/)).toHaveTextContent('插件更新01-01 11:04 送审')
  })

  it('笔名和评论的标签', async () => {
    serve(owner(emptySecretary, { ...blog, commentsTotal: 3 }))
    open()

    await screen.findByRole('heading', { level: 1 })
    expect(rowOf(/明明/)).toHaveTextContent('笔名01-01 11:04 提交')
    expect(rowOf(/条评论待审核/).textContent).toBe('3 条评论待审核评论去审核')
  })

  it('不是今年的写全年份；跨年按北京时间算', async () => {
    const plugins = [
      { ...plugin, name: '去年的', submittedAt: '2026-12-31T13:40:00Z' },
      { ...plugin, name: '今年的', submittedAt: '2026-12-31T16:30:00Z' },
    ]
    serve(owner({ ...emptySecretary, plugins, pluginsTotal: 2 }, emptyBlog))
    open()

    await screen.findByRole('heading', { level: 1 })
    expect(rowOf(/去年的/)).toHaveTextContent('Luna，2026-12-31 21:40 送审')
    expect(rowOf(/今年的/)).toHaveTextContent('Luna，01-01 00:30 送审')
  })

  it('标题里的标签原样当文字', async () => {
    const name = '<img src=x onerror=alert(1)><script>alert(2)</script>'
    serve(owner({ ...secretary, plugins: [{ ...plugin, name }] }, emptyBlog))
    open()

    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByText(`「${name}」`)).toBeInTheDocument()
    expect(document.querySelector('main img, main script')).toBeNull()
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
    expect(title()).toHaveTextContent('有 60 件事等你处理')
  })
})

describe('总览的大标题直接说结论', () => {
  const NOT_READY = { status: 'not_ready' }
  const DOWN_SITE = { status: 'unavailable' }

  it.each([
    ['有事', secretary, blog, '有 4 件事等你处理', '我的秘书 2 件，博客 2 件'],
    ['没事', emptySecretary, emptyBlog, '没有要你处理的事', '我的秘书和博客都查过了'],
    [
      '一个站没查到且读到 0 件',
      emptySecretary,
      NOT_READY,
      '我的秘书没有要处理的事',
      '博客还没接上，那边有没有事，这里看不到',
    ],
    [
      '反过来：秘书读不出来、博客没事',
      DOWN_SITE,
      emptyBlog,
      '博客没有要处理的事',
      '我的秘书读不出来，那边有没有事，这里看不到',
    ],
    [
      '一个站没查到但别处有事',
      secretary,
      DOWN_SITE,
      '有 2 件事等你处理',
      '我的秘书 2 件；博客读不出来，没算在内',
    ],
    [
      '两个站都没查到',
      DOWN_SITE,
      NOT_READY,
      '暂时看不到有没有事',
      '我的秘书读不出来，博客还没接上',
    ],
  ])('%s', async (_name, s, b, heading, sub) => {
    serve(owner(s, b))
    open()

    await screen.findByRole('heading', { level: 1, name: heading })
    expect(verdict()).toBe(sub)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})

describe('总览里两个站各占一块', () => {
  it('有事：状态、件数、链接；图标对读屏隐藏', async () => {
    serve(owner())
    open()
    await screen.findByRole('heading', { level: 1 })

    for (const name of ['我的秘书', '博客']) {
      expect(panel(name)).toHaveTextContent('已接上')
      expect(within(panel(name)).getByText('2', { exact: true })).toBeInTheDocument()
      for (const svg of panel(name).querySelectorAll('svg')) {
        expect(svg).toHaveAttribute('aria-hidden', 'true')
      }
      expect(panel(name).querySelector('svg')).not.toBeNull()
    }
    const links = (name: string) => within(panel(name)).getAllByRole('link')
    expect(links('我的秘书').at(-2)).toHaveTextContent('打开插件审核页')
    expect(links('我的秘书').at(-2)).toHaveAttribute('href', REVIEW)
    expect(links('我的秘书').at(-1)).toHaveTextContent('用户反馈和程序错误')
    expect(links('我的秘书').at(-1)).toHaveAttribute(
      'href',
      'https://github.com/CurryXuXiaoGang/mysecretary/issues',
    )
    expect(links('博客').at(-1)).toHaveTextContent('打开博客后台')
    expect(links('博客').at(-1)).toHaveAttribute('href', 'https://blog.curryxu.com/write/admin')
  })

  it('没有事的一块：写什么时候会列在这里，0 件不写数字，没有角标', async () => {
    serve(owner(emptySecretary, emptyBlog))
    open()
    await screen.findByRole('heading', { level: 1 })

    expect(panel('我的秘书')).toHaveTextContent('没有要处理的事')
    expect(panel('我的秘书')).toHaveTextContent('有人送审插件、反映插件有问题时，列在这里')
    expect(panel('博客')).toHaveTextContent(
      '有人提交文章、改笔名和简介时，列在这里；评论开放以后也列在这里',
    )
    for (const name of ['我的秘书', '博客']) {
      expect(within(panel(name)).queryByText('0')).toBeNull()
    }
    expect(screen.queryByRole('list', { name: /的待处理$/ })).toBeNull()
    expect(screen.getByRole('link', { name: '总览' })).toBeInTheDocument()
  })

  it('博客还没接上：说明一句，没有重试和「打开博客后台」', async () => {
    serve(owner(secretary, { status: 'not_ready' }))
    open()
    await screen.findByRole('heading', { level: 1 })

    expect(within(panel('博客')).getAllByText('还没接上')).toHaveLength(2)
    expect(panel('博客')).toHaveTextContent(
      '博客后台上线以后，这里列出待审核的文章、笔名和简介修改；评论开放以后也列在这里',
    )
    expect(within(panel('博客')).queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link', { name: '打开博客后台' })).toBeNull()
    expect(screen.getByRole('link', { name: '打开插件审核页' })).toBeInTheDocument()
  })

  it('秘书还没接上', async () => {
    serve(owner({ status: 'not_ready' }, emptyBlog))
    open()
    await screen.findByRole('heading', { level: 1 })

    expect(panel('我的秘书')).toHaveTextContent(
      '秘书那边接上以后，这里列出送审的插件和被反映问题的插件',
    )
  })
})

describe('处理事项在原站完成', () => {
  it('每条的链接；评论给了数就列成一条', async () => {
    serve(owner(secretary, { ...blog, commentsTotal: 3 }))
    open()

    await screen.findByRole('heading', { level: 1, name: '有 7 件事等你处理' })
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
    expect(screen.queryByText(/评论开放以后/)).toBeNull()
  })

  it('评论功能还没有：博客那块带一句', async () => {
    serve(owner())
    open()
    await screen.findByRole('heading', { level: 1 })
    expect(panel('博客')).toHaveTextContent('评论开放以后也列在这里')
  })

  it('给了评论数是 0：不列，空块的说明里算上评论', async () => {
    serve(owner(emptySecretary, { ...emptyBlog, commentsTotal: 0 }))
    open()
    await screen.findByRole('heading', { level: 1 })
    expect(panel('博客')).toHaveTextContent(
      '有人提交文章、改笔名和简介、发表待审的评论时，列在这里',
    )
    expect(screen.queryByText(/评论开放以后/)).toBeNull()
  })

  it('处理完点刷新，那一条没有了，总数少 1', async () => {
    serve(owner(), owner({ ...secretary, plugins: [], pluginsTotal: 0 }))
    open()

    await screen.findByRole('heading', { level: 1 })
    await userEvent.click(screen.getByRole('button', { name: '刷新' }))

    await waitFor(() => expect(screen.queryByText('「喝水打卡」')).toBeNull())
    expect(title()).toHaveTextContent('有 3 件事等你处理')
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

    expect(title()).toHaveTextContent('没有要你处理的事')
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
    const asked = pending.length

    act(() => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    })

    expect(document.body.textContent).toBe('')
    expect(pending).toHaveLength(asked + 1)
  })
})

describe('一个站出问题只影响它那一块', () => {
  it('读不出来：另一个站照常列出，重试后焦点到标题', async () => {
    const admin = serve(owner({ status: 'unavailable' }))
    open()

    await screen.findByRole('heading', { level: 1 })
    expect(panel('我的秘书')).toHaveTextContent('读不出来')
    expect(panel('我的秘书')).toHaveTextContent('这次没取到，可能是那边暂时出错或太慢')
    expect(screen.getByText(/部署笔记/)).toBeInTheDocument()

    admin.mockImplementation(() => Promise.resolve(response(owner())))
    const retry = screen.getByRole('button', { name: '重试（我的秘书）' })
    retry.focus()
    await userEvent.keyboard('{Enter}')

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: '重试（我的秘书）' })).toBeNull(),
    )
    expect(title()).toHaveFocus()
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
