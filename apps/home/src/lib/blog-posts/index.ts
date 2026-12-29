// 博客公开接口 GET /api/v1/posts，约定见 blog 仓库的 apps/api/openapi.json

const TIMEOUT_MS = 8000
const COUNT = 3

export type Post = { title: string; summary: string; url: string; publishedAt: string }

/** reason 只有原因类别，可以直接写进控制台：不带地址参数和返回正文 */
export class PostsError extends Error {
  readonly reason: string
  constructor(reason: string) {
    super(`blog posts unavailable: ${reason}`)
    this.reason = reason
  }
}

const unrecognized = () => new PostsError('格式不对')

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 只认博客自己域名下的 https 地址。blob:、filesystem: 的 origin 也会是博客，要另看协议 */
function blogUrl(value: string, blogOrigin: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw unrecognized()
  }
  if (
    url.protocol !== 'https:' ||
    url.origin !== new URL(blogOrigin).origin ||
    url.username ||
    url.password
  ) {
    throw unrecognized()
  }
  return url.href
}

function toPost(item: unknown, blogOrigin: string): Post {
  if (!isRecord(item)) throw unrecognized()
  const { title, summary, url, publishedAt } = item
  if (
    typeof title !== 'string' ||
    title.trim() === '' ||
    typeof summary !== 'string' ||
    typeof url !== 'string' ||
    typeof publishedAt !== 'string' ||
    Number.isNaN(Date.parse(publishedAt))
  ) {
    throw unrecognized()
  }
  return { title, summary, url: blogUrl(url, blogOrigin), publishedAt }
}

/** 最近的 3 篇。取不到抛 PostsError；调用方取消时抛 signal 的原因 */
export async function loadRecentPosts(blogOrigin: string, signal?: AbortSignal): Promise<Post[]> {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, TIMEOUT_MS)
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort)
  if (signal?.aborted) abort()
  // 走到哪一步决定意外错误算哪一类
  let stage = '网络或被拦'
  try {
    // no-cache：下线的文章不能从浏览器缓存里出来。它不是请求头，不会引出预检
    const response = await fetch(`${blogOrigin}/api/v1/posts?page_size=${COUNT}`, {
      credentials: 'omit',
      cache: 'no-cache',
      // 接口不该重定向：跟过去等于让博客指使页面请求别的地址
      redirect: 'error',
      signal: controller.signal,
    })
    if (response.status !== 200) throw new PostsError(`状态码 ${response.status}`)
    stage = '格式不对'
    // 读正文也算在超时里
    const body: unknown = await response.json()
    if (!isRecord(body) || !Array.isArray(body.items)) throw unrecognized()
    return body.items.map((item) => toPost(item, blogOrigin)).slice(0, COUNT)
  } catch (error) {
    signal?.throwIfAborted()
    if (timedOut) throw new PostsError('超时')
    throw error instanceof PostsError ? error : new PostsError(stage)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

export function shanghaiDate(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(iso))
}
