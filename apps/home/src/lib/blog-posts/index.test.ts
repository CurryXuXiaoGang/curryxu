import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadRecentPosts, PostsError, shanghaiDate } from '.'

const BLOG = 'https://blog.curryxu.com'
const post = (n: number, extra: object = {}) => ({
  slug: `p${n}`,
  title: `标题 ${n}`,
  summary: `摘要 ${n}`,
  coverImageUrl: null,
  url: `${BLOG}/posts/p${n}/`,
  publishedAt: '2026-12-27T17:30:00Z',
  ...extra,
})

function answer(response: Response) {
  const fetchSpy = vi.fn().mockResolvedValue(response)
  vi.stubGlobal('fetch', fetchSpy)
  return fetchSpy
}
/** 按顺序给出各次答复，最后一个一直重复；正文只能读一次，所以每次新建 */
function replies(...bodies: unknown[]) {
  let call = 0
  const fetchSpy = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
    Response.json(bodies[Math.min(call++, bodies.length - 1)]),
  )
  vi.stubGlobal('fetch', fetchSpy)
  return fetchSpy
}
const json = (body: unknown) => replies(body)
/** 请求过的地址 */
const urls = (fetchSpy: { mock: { calls: unknown[][] } }) =>
  fetchSpy.mock.calls.map((call) => call[0])
const address = (lang: string) => `${BLOG}/api/v1/posts?language=${lang}&page_size=3`
const ownerAddress = (lang: string) =>
  `${BLOG}/api/v1/posts?author=curry&language=${lang}&page_size=3`

/** 一直不给结果，直到请求的 signal 被中止 */
const aborted = (signal: AbortSignal) =>
  new Promise<never>((_, reject) =>
    signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))),
  )

async function reason() {
  const error = await loadRecentPosts(BLOG, 'zh').catch((thrown: unknown) => thrown)
  expect(error).toBeInstanceOf(PostsError)
  return (error as PostsError).reason
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('向博客取文章', () => {
  it('请求的样子：不带 Cookie、不加请求头、每次向博客确认、不跟随重定向', async () => {
    const fetchSpy = json({ items: [post(1)] })
    await loadRecentPosts(BLOG, 'zh')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const [url, init] = fetchSpy.mock.calls[0]
    expect(url).toBe('https://blog.curryxu.com/api/v1/posts?author=curry&language=zh&page_size=3')
    expect(Object.keys(init).sort()).toEqual(['cache', 'credentials', 'redirect', 'signal'])
    expect(init).toMatchObject({ credentials: 'omit', cache: 'no-cache', redirect: 'error' })
  })

  it('标题首尾的空白原样保留', async () => {
    json({ items: [post(1, { title: '  标题 ' })] })
    const [first] = await loadRecentPosts(BLOG, 'zh')
    expect(first.title).toBe('  标题 ')
  })

  it('多于 3 篇只取前 3 篇，顺序不变', async () => {
    json({ items: [post(1), post(2), post(3, { summary: '' }), post(4)] })
    const posts = await loadRecentPosts(BLOG, 'zh')
    expect(posts.map((p) => p.title)).toEqual(['标题 1', '标题 2', '标题 3'])
    expect(posts[2].summary).toBe('')
    expect(posts[0]).toEqual({
      title: '标题 1',
      summary: '摘要 1',
      url: `${BLOG}/posts/p1/`,
      publishedAt: '2026-12-27T17:30:00Z',
      language: 'zh',
      byOwner: false,
    })
  })

  it('发布日期按上海时间', () => {
    expect(shanghaiDate('2026-12-27T17:30:00Z')).toBe('2026-12-28')
    expect(shanghaiDate('2026-12-27T15:59:59Z')).toBe('2026-12-27')
  })
})

const zh = (n: number) => post(n, { language: 'zh' })
const en = (n: number) => post(n, { language: 'en' })
const listed = async (lang: 'zh' | 'en') =>
  (await loadRecentPosts(BLOG, lang)).map((p) => [p.title, p.language])

describe('文章按界面语言列出', () => {
  it('混着两种语言：只要界面语言的，不用另一种补足', async () => {
    const fetchSpy = json({ items: [zh(1), en(2), zh(3)] })
    await expect(listed('en')).resolves.toEqual([['标题 2', 'en']])
    expect(urls(fetchSpy)).toEqual([ownerAddress('en')])
  })

  it('先筛后取 3 篇', async () => {
    json({ items: [zh(1), en(2), en(3), en(4), en(5)] })
    await expect(listed('en')).resolves.toEqual([
      ['标题 2', 'en'],
      ['标题 3', 'en'],
      ['标题 4', 'en'],
    ])
  })

  it('没有 language 算中文', async () => {
    json({ items: [post(1), post(2)] })
    await expect(listed('zh')).resolves.toEqual([
      ['标题 1', 'zh'],
      ['标题 2', 'zh'],
    ])
  })

  it('不认识的语言跳过，不因它按取不到处理', async () => {
    json({
      items: [
        post(1, { language: 'ja', url: 'https://evil.test/a' }),
        post(2, { language: null }),
        post(3, { language: 'EN' }),
        post(4, { language: 1 }),
        zh(5),
      ],
    })
    await expect(listed('zh')).resolves.toEqual([['标题 5', 'zh']])
  })

  it('另一种语言的条目不合格，整体按取不到', async () => {
    json({ items: [zh(1), post(2, { language: 'en', url: 'https://evil.test/a' })] })
    await expect(reason()).resolves.toBe('格式不对')
  })
})

describe('没有本语言文章时列另一种', () => {
  it('旧博客接口：英文界面用同一答复里的中文，只请求一次', async () => {
    const fetchSpy = json({ items: [post(1), post(2)] })
    await expect(listed('en')).resolves.toEqual([
      ['标题 1', 'zh'],
      ['标题 2', 'zh'],
    ])
    expect(urls(fetchSpy)).toEqual([ownerAddress('en')])
  })

  it('本语言为空时再请求一次，只取另一种', async () => {
    const fetchSpy = replies({ items: [] }, { items: [en(9), zh(1)] })
    await expect(listed('en')).resolves.toEqual([['标题 1', 'zh']])
    expect(urls(fetchSpy)).toEqual([ownerAddress('en'), ownerAddress('zh')])
  })

  it('中文界面只有英文文章', async () => {
    const fetchSpy = replies({ items: [] }, { items: [en(1)] })
    await expect(listed('zh')).resolves.toEqual([['标题 1', 'en']])
    expect(urls(fetchSpy)).toEqual([ownerAddress('zh'), ownerAddress('en')])
  })

  it('全是不认识的语言：也再请求一次', async () => {
    const fetchSpy = replies({ items: [post(1, { language: 'ja' })] }, { items: [zh(2)] })
    await expect(listed('en')).resolves.toEqual([['标题 2', 'zh']])
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  it('两种都没有：带作者和不带作者各取两种，请求恰好四次', async () => {
    const fetchSpy = json({ items: [], page: 1, pageSize: 3, total: 0 })
    await expect(listed('zh')).resolves.toEqual([])
    expect(urls(fetchSpy)).toEqual([
      ownerAddress('zh'),
      ownerAddress('en'),
      address('zh'),
      address('en'),
    ])
  })
})

const by = (handle: string | null) => ({ author: { name: '某人', handle } })
const own = (n: number, language = 'zh') => post(n, { language, ...by('curry') })
/** 作者资料关着：带作者条件的一律是空的 */
function switchedOff(lists: { zh?: object[]; en?: object[] }) {
  const fetchSpy = vi.fn(async (url: string) => {
    const query = new URL(url).searchParams
    const items = query.has('author') ? [] : lists[query.get('language') as 'zh' | 'en']
    return Response.json({ items: items ?? [] })
  })
  vi.stubGlobal('fetch', fetchSpy)
  return fetchSpy
}

describe('最近的文章列表', () => {
  it('别人的文章不出现：含已退出写作的，其余字段也不校验', async () => {
    const fetchSpy = json({
      items: [
        post(1, by('bob')),
        own(2),
        post(3, by('')),
        post(4, by(null)),
        post(5, { ...by('bob'), url: 'https://evil.test/a' }),
        own(6),
      ],
    })
    const posts = await loadRecentPosts(BLOG, 'zh')
    expect(posts.map((p) => [p.title, p.byOwner])).toEqual([
      ['标题 2', true],
      ['标题 6', true],
    ])
    expect(urls(fetchSpy)).toEqual([ownerAddress('zh')])
  })

  it('不带作者条件再取时也不列别人的', async () => {
    const fetchSpy = replies(
      { items: [] },
      { items: [] },
      { items: [post(1, by('bob'))] },
      { items: [post(2, { language: 'en', ...by('') })] },
    )
    await expect(listed('zh')).resolves.toEqual([])
    expect(fetchSpy).toHaveBeenCalledTimes(4)
  })

  it('作者资料关着：带作者的两种都空后，列不带作者条件的', async () => {
    const fetchSpy = switchedOff({ zh: [post(1, { author: null }), post(2)] })
    const posts = await loadRecentPosts(BLOG, 'zh')
    expect(posts.map((p) => [p.title, p.byOwner])).toEqual([
      ['标题 1', false],
      ['标题 2', false],
    ])
    expect(urls(fetchSpy)).toEqual([ownerAddress('zh'), ownerAddress('en'), address('zh')])
  })
})

describe('向博客取文章：另一种语言已经取到过', () => {
  const held = (byOwner: boolean) => [
    {
      title: '手里的',
      summary: '',
      url: `${BLOG}/posts/p1/`,
      publishedAt: '2026-12-27T17:30:00Z',
      language: 'zh' as const,
      byOwner,
    },
  ]

  it('站长署名的直接用，只请求本语言', async () => {
    const fetchSpy = json({ items: [] })
    const known = held(true)
    await expect(loadRecentPosts(BLOG, 'en', undefined, known)).resolves.toEqual(known)
    expect(urls(fetchSpy)).toEqual([ownerAddress('en')])
  })

  it('作者资料关着时切换语言：本语言有文章就不用手里的顶替', async () => {
    const fetchSpy = switchedOff({ en: [post(2, { language: 'en' })] })
    const posts = await loadRecentPosts(BLOG, 'en', undefined, held(false))
    expect(posts.map((p) => p.title)).toEqual(['标题 2'])
    expect(urls(fetchSpy)).toEqual([ownerAddress('en'), ownerAddress('zh'), address('en')])
  })

  it('作者资料关着且本语言没有：最后才用手里的，不再请求另一种', async () => {
    const fetchSpy = switchedOff({})
    const known = held(false)
    await expect(loadRecentPosts(BLOG, 'en', undefined, known)).resolves.toEqual(known)
    expect(urls(fetchSpy)).toEqual([ownerAddress('en'), ownerAddress('zh'), address('en')])
  })
})

/** 第一次按 first 答复，第二次按 second */
function twice(first: () => Promise<Response>, second: (signal: AbortSignal) => Promise<Response>) {
  const signals: AbortSignal[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn((_: string, init: RequestInit) => {
      signals.push(init.signal!)
      return signals.length === 1 ? first() : second(init.signal!)
    }),
  )
  return signals
}
const empty = async () => Response.json({ items: [] })

describe('等待博客时', () => {
  it('两次都慢：从第一条请求起合计 8 秒超时', async () => {
    vi.useFakeTimers()
    const signals = twice(
      () => new Promise((resolve) => setTimeout(() => resolve(Response.json({ items: [] })), 5000)),
      aborted,
    )
    let outcome: string | undefined
    void loadRecentPosts(BLOG, 'zh').catch((error: PostsError) => (outcome = error.reason))
    await vi.advanceTimersByTimeAsync(7999)
    expect(signals).toHaveLength(2)
    expect(outcome).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    expect(outcome).toBe('超时')
  })

  it('带作者和不带作者两遍合计 8 秒超时', async () => {
    vi.useFakeTimers()
    const slow = () =>
      new Promise<Response>((resolve) =>
        setTimeout(() => resolve(Response.json({ items: [] })), 3000),
      )
    let calls = 0
    const signals = twice(slow, (signal) => (++calls === 1 ? slow() : aborted(signal)))
    let outcome: string | undefined
    void loadRecentPosts(BLOG, 'zh').catch((error: PostsError) => (outcome = error.reason))
    await vi.advanceTimersByTimeAsync(7999)
    expect(signals).toHaveLength(3)
    expect(outcome).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    expect(outcome).toBe('超时')
  })
})

describe('取不到文章时', () => {
  it('第二条请求失败', async () => {
    const signals = twice(empty, async () => new Response(null, { status: 500 }))
    await expect(reason()).resolves.toBe('状态码 500')
    expect(signals).toHaveLength(2)
  })

  it('第二条请求途中取消：抛出取消原因，请求也中止', async () => {
    const signals = twice(empty, aborted)
    const controller = new AbortController()
    const result = loadRecentPosts(BLOG, 'zh', controller.signal).catch((error: unknown) => error)
    await vi.waitFor(() => expect(signals).toHaveLength(2))
    controller.abort()
    await expect(result).resolves.toBe(controller.signal.reason)
    expect(signals[1].aborted).toBe(true)
  })

  it.each([500, 204, 404])('状态码 %i', async (status) => {
    answer(new Response(null, { status }))
    await expect(reason()).resolves.toBe(`状态码 ${status}`)
  })

  it('网络错误或被浏览器拦下', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(reason()).resolves.toBe('网络或被拦')
  })

  it('返回的是网页', async () => {
    answer(new Response('<!doctype html><title>x</title>'))
    await expect(reason()).resolves.toBe('格式不对')
  })

  it.each([
    ['null', null],
    ['数组', [post(1)]],
    ['字符串', 'x'],
    ['没有 items', {}],
    ['items 不是数组', { items: {} }],
    ['条目不是对象', { items: [null] }],
    ['缺标题', { items: [post(1, { title: undefined })] }],
    ['空标题', { items: [post(1, { title: '' })] }],
    ['标题只有空白', { items: [post(1, { title: ' \n\t\u3000' })] }],
    ['缺摘要', { items: [post(1, { summary: null })] }],
    ['缺地址', { items: [post(1, { url: undefined })] }],
    ['缺日期', { items: [post(1, { publishedAt: undefined })] }],
    ['日期解析不了', { items: [post(1, { publishedAt: 'soon' })] }],
    ['第四条不对也算', { items: [post(1), post(2), post(3), {}] }],
  ])('格式不对：%s', async (_, body) => {
    json(body)
    await expect(reason()).resolves.toBe('格式不对')
  })

  it.each([
    'http://blog.curryxu.com/posts/a/',
    'https://blog.curryxu.com.evil.test/posts/a/',
    'https://evil.test/posts/a/',
    'https://a@blog.curryxu.com/posts/a/',
    'https://:p@blog.curryxu.com/posts/a/',
    'https://blog.curryxu.com:8443/posts/a/',
    'javascript:alert(1)',
    '/posts/a/',
    // 浏览器里这两种的 origin 也是博客。Node 里只有 blob: 如此，
    // filesystem: 靠 e2e/posts.spec.ts 守住
    'blob:https://blog.curryxu.com/abc',
    'filesystem:https://blog.curryxu.com/temporary/a',
  ])('指向别处的地址：%s', async (url) => {
    json({ items: [post(1, { url })] })
    await expect(reason()).resolves.toBe('格式不对')
  })

  it.each([
    ['没有答复', (_: string, init: RequestInit) => aborted(init.signal!)],
    [
      '读正文时卡住',
      (_: string, init: RequestInit) =>
        Promise.resolve({ status: 200, json: () => aborted(init.signal!) }),
    ],
  ])('8 秒超时：%s', async (_, fetchImpl) => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn(fetchImpl))
    let outcome: string | undefined
    void loadRecentPosts(BLOG, 'zh').catch((error: PostsError) => (outcome = error.reason))
    await vi.advanceTimersByTimeAsync(7999)
    expect(outcome).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    expect(outcome).toBe('超时')
  })

  it('调用方取消时抛出取消原因，不算取不到', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_: string, init: RequestInit) => aborted(init.signal!)),
    )
    const controller = new AbortController()
    const result = loadRecentPosts(BLOG, 'zh', controller.signal).catch((error: unknown) => error)
    controller.abort()
    await expect(result).resolves.not.toBeInstanceOf(PostsError)
  })
})
