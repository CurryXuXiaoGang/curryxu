// 组件测试用的假接口：按地址回复，记下每次请求
import { vi } from 'vitest'

export interface Reply {
  status: number
  body?: unknown
}
type Step = Reply | Promise<Reply>
type Route = Step | Step[] | 'hang'

export const ok = (body: unknown): Reply => ({ status: 200, body })
export const MISSING: Reply = { status: 404, body: { statusCode: 404 } }
export const MFA: Reply = { status: 403, body: { statusCode: 403, mfaRequired: true } }

export const TODO = ok({
  secretary: { status: 'ok', plugins: [], pluginsTotal: 0, reports: [], reportsTotal: 0 },
  blog: { status: 'ok', posts: [], postsTotal: 0, profiles: [], profilesTotal: 0 },
})

/** 数组里的回复按顺序用，用完重复最后一个 */
export function serve(routes: Partial<Record<'todo' | 'overview' | 'users' | 'user', Route>>) {
  const calls: { url: string; body?: unknown }[] = []
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    // 页眉的会话查询：不算后台请求
    if (url.endsWith('/auth/session')) return new Response('{"status":"anonymous"}')
    calls.push(init?.body ? { url, body: JSON.parse(init.body as string) } : { url })
    const name = url.split('?')[0].split('/').pop() as keyof typeof routes
    // 总览一打开就要统计：没配的当作一直不回，免得被当成失去资格
    const route = routes[name] ?? (name === 'overview' ? 'hang' : MISSING)
    if (route === 'hang') return new Promise<Response>(() => {})
    const step = Array.isArray(route) ? (route.length > 1 ? route.shift()! : route[0]) : route
    const { status, body } = await step
    return new Response(JSON.stringify(body), { status })
  })
  return calls
}

const account = {
  nickname: '小林',
  email: 'li***@example.com',
  createdAt: '2026-12-05T01:00:00Z',
  lastSeenAt: null as string | null,
}

export function item(over: Record<string, unknown> & { id: string }) {
  return {
    ...account,
    secretary: { usage: 'on', activeDays: 1, messages: 1 },
    blog: { publishedPosts: 0, likesAndFavorites: 0 },
    ...over,
  }
}

export function list(items: unknown[], over: Record<string, unknown> = {}) {
  return {
    items,
    page: 1,
    pageSize: 50,
    total: items.length,
    secretaryStatus: 'ok',
    blogStatus: 'ok',
    ...over,
  }
}

export const usage = {
  usage: 'on',
  actions: [
    { label: '聊天', count: 64 },
    { label: '看日历', count: 22 },
  ],
  commonHours: [7, 8, 21],
  platforms: { android: 12, ios: 0, web: 3 },
  inputs: { text: 45, voice: 19 },
  daysPerWeek: 5,
  plugins: { builtin: ['每日 AI 新闻'], others: 2 },
  steps: [
    { at: '2027-01-01T03:04:00Z', text: '打开了 App' },
    { at: '2027-01-01T00:12:00Z', text: '发了一条消息（打字，21 到 100 个字）' },
    { at: '2026-12-31T15:30:00Z', text: '<img src=x>' },
  ],
  stepsTruncated: false,
}

export function detail(
  id: { id: string },
  user: Record<string, unknown> = {},
  secretary: Record<string, unknown> = usage,
) {
  return {
    user: { ...account, ...id, ...user },
    secretary: { status: 'ok', ...secretary },
    blog: {
      status: 'ok',
      penName: '小林笔记',
      publishedPosts: 2,
      likesAndFavorites: 5,
      published: [{ at: '2026-12-20T02:00:00Z' }],
      pending: [],
    },
  }
}
