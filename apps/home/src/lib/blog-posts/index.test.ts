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
const json = (body: unknown) => answer(Response.json(body))

async function reason() {
  const error = await loadRecentPosts(BLOG).catch((thrown: unknown) => thrown)
  expect(error).toBeInstanceOf(PostsError)
  return (error as PostsError).reason
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('向博客取文章', () => {
  it('请求的样子：不带 Cookie、不加请求头、每次向博客确认、不跟随重定向', async () => {
    const fetchSpy = json({ items: [] })
    await loadRecentPosts(BLOG)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const [url, init] = fetchSpy.mock.calls[0]
    expect(url).toBe('https://blog.curryxu.com/api/v1/posts?page_size=3')
    expect(Object.keys(init).sort()).toEqual(['cache', 'credentials', 'redirect', 'signal'])
    expect(init).toMatchObject({ credentials: 'omit', cache: 'no-cache', redirect: 'error' })
  })

  it('标题首尾的空白原样保留', async () => {
    json({ items: [post(1, { title: '  标题 ' })] })
    const [first] = await loadRecentPosts(BLOG)
    expect(first.title).toBe('  标题 ')
  })

  it('空列表', async () => {
    json({ items: [], page: 1, pageSize: 3, total: 0 })
    await expect(loadRecentPosts(BLOG)).resolves.toEqual([])
  })

  it('多于 3 篇只取前 3 篇，顺序不变', async () => {
    json({ items: [post(1), post(2), post(3, { summary: '' }), post(4)] })
    const posts = await loadRecentPosts(BLOG)
    expect(posts.map((p) => p.title)).toEqual(['标题 1', '标题 2', '标题 3'])
    expect(posts[2].summary).toBe('')
    expect(posts[0]).toEqual({
      title: '标题 1',
      summary: '摘要 1',
      url: `${BLOG}/posts/p1/`,
      publishedAt: '2026-12-27T17:30:00Z',
    })
  })

  it('发布日期按上海时间', () => {
    expect(shanghaiDate('2026-12-27T17:30:00Z')).toBe('2026-12-28')
    expect(shanghaiDate('2026-12-27T15:59:59Z')).toBe('2026-12-27')
  })
})

describe('取不到文章时', () => {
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

  /** 一直不给结果，直到请求的 signal 被中止 */
  const aborted = (signal: AbortSignal) =>
    new Promise<never>((_, reject) =>
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))),
    )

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
    void loadRecentPosts(BLOG).catch((error: PostsError) => (outcome = error.reason))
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
    const result = loadRecentPosts(BLOG, controller.signal).catch((error: unknown) => error)
    controller.abort()
    await expect(result).resolves.not.toBeInstanceOf(PostsError)
  })
})
