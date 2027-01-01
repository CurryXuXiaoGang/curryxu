// 博客公开接口 GET /api/v1/posts，约定见 blog 仓库的 apps/api/openapi.json

import type { Lang } from '../i18n'

const TIMEOUT_MS = 8000
const COUNT = 3
/** 站长的作者主页地址；博客规定它不能改 */
const OWNER = 'curry'

export type Post = {
  title: string
  summary: string
  url: string
  publishedAt: string
  language: Lang
  /** 答复里署名是站长；作者为空（博客没打开作者资料）时是 false */
  byOwner: boolean
}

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

/** 别人写的和不认识语言的返回 null，不再校验它的其余字段 */
function toPost(item: unknown, blogOrigin: string): Post | null {
  if (!isRecord(item)) throw unrecognized()
  const { title, summary, url, publishedAt, author } = item
  // 退出写作的人 author 还在、handle 为空，一样算别人
  if (author != null && !(isRecord(author) && author.handle === OWNER)) return null
  // 旧接口没有这一项，那时只有中文
  const language = item.language === undefined ? 'zh' : item.language
  if (language !== 'zh' && language !== 'en') return null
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
  return {
    title,
    summary,
    url: blogUrl(url, blogOrigin),
    publishedAt,
    language,
    byOwner: author != null,
  }
}

/**
 * 站长写的最近 3 篇，语言相同：优先 lang，一篇都没有时给另一种。
 * 先带作者条件取，两种都没有再不带条件取一遍：博客没打开作者资料时带条件一律是空的。
 * known 是另一种语言已经取到的文章，有它就不为回退再请求
 * 取不到抛 PostsError；调用方取消时抛 signal 的原因
 */
export async function loadRecentPosts(
  blogOrigin: string,
  lang: Lang,
  signal?: AbortSignal,
  known: Post[] = [],
): Promise<Post[]> {
  // 各次请求共用：8 秒从第一条发出起算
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
  const request = async (query: string, language: Lang): Promise<Post[]> => {
    stage = '网络或被拦'
    // no-cache：下线的文章不能从浏览器缓存里出来。它不是请求头，不会引出预检
    const response = await fetch(
      `${blogOrigin}/api/v1/posts?${query}language=${language}&page_size=${COUNT}`,
      {
        credentials: 'omit',
        cache: 'no-cache',
        // 接口不该重定向：跟过去等于让博客指使页面请求别的地址
        redirect: 'error',
        signal: controller.signal,
      },
    )
    if (response.status !== 200) throw new PostsError(`状态码 ${response.status}`)
    stage = '格式不对'
    // 读正文也算在超时里
    const body: unknown = await response.json()
    if (!isRecord(body) || !Array.isArray(body.items)) throw unrecognized()
    return body.items.map((item) => toPost(item, blogOrigin)).filter((post) => post !== null)
  }
  // 旧接口忽略 language，所以答复要自己再筛，先筛后取
  const only = (posts: Post[], language: Lang) =>
    posts.filter((post) => post.language === language).slice(0, COUNT)
  const fallback: Lang = lang === 'zh' ? 'en' : 'zh'
  const pass = async (query: string, reusable: Post[]) => {
    const first = await request(query, lang)
    const own = only(first, lang)
    if (own.length > 0) return own
    const borrowed = only(first, fallback)
    if (borrowed.length > 0) return borrowed
    if (reusable.length > 0) return reusable
    return only(await request(query, fallback), fallback)
  }
  try {
    // 没署名的 known 说明带条件是空的，不代表本语言没有文章，第一遍不能拿它顶替
    const signed = await pass(`author=${OWNER}&`, known.every((post) => post.byOwner) ? known : [])
    return signed.length > 0 ? signed : await pass('', known)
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
