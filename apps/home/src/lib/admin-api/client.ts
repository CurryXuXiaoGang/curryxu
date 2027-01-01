import type { Overview, Todo, UserDetail, UserList } from './types'

export type TodoResult =
  { kind: 'ok'; todo: Todo } | { kind: 'not_found' | 'mfa_required' | 'unreachable' }

export type Result<T> =
  { kind: 'ok'; data: T } | { kind: 'not_found' | 'mfa_required' | 'unreachable' }

type Check = (value: unknown) => boolean

const text: Check = (v) => typeof v === 'string'
const count: Check = (v) => Number.isInteger(v) && (v as number) >= 0
const flag: Check = (v) => typeof v === 'boolean'
const time: Check = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v))
const optional =
  (check: Check): Check =>
  (v) =>
    v === undefined || check(v)

const date: Check = (v) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v))
const nullable =
  (check: Check): Check =>
  (v) =>
    v === null || check(v)
const each =
  (check: Check): Check =>
  (v) =>
    Array.isArray(v) && v.every(check)
const oneOf =
  (...values: unknown[]): Check =>
  (v) =>
    values.includes(v)
const between =
  (min: number, max: number): Check =>
  (v) =>
    count(v) && (v as number) >= min && (v as number) <= max

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

const shape =
  (fields: Record<string, Check>): Check =>
  (v) =>
    isObject(v) && Object.entries(fields).every(([key, check]) => check(v[key]))

const list = (fields: Record<string, Check>): Check => each(shape(fields))

const block = (fields: Record<string, Check>): Check => {
  const ok = shape(fields)
  return (v) =>
    isObject(v) &&
    (v.status === 'not_ready' || v.status === 'unavailable' || (v.status === 'ok' && ok(v)))
}

const submission = { submittedAt: time, isUpdate: flag }

// 读不懂的回复当作连不上，不让页面画到一半崩掉
const isTodo = shape({
  secretary: block({
    plugins: list({
      ...submission,
      name: text,
      authorName: (v) => v === null || typeof v === 'string',
    }),
    pluginsTotal: count,
    reports: list({ name: text, count, latestAt: time }),
    reportsTotal: count,
  }),
  blog: block({
    posts: list({ ...submission, id: text, title: text, penName: text }),
    postsTotal: count,
    profiles: list({ penName: text, proposedPenName: text, submittedAt: time }),
    profilesTotal: count,
    commentsTotal: optional(count),
  }),
})

const isOverview = shape({
  from: date,
  to: date,
  users: shape({ total: count, new: count }),
  secretary: block({
    activeYesterday: count,
    active7d: count,
    retention7d: shape({ kept: count, cohort: count }),
    daily: list({ date, users: count }),
    actions: list({ label: text, users: count }),
    hours: list({ weekday: between(1, 7), hour: between(0, 23), users: count }),
  }),
  blog: block({
    daily: list({ date, views: count }),
    since: nullable(date),
    views: count,
    topPosts: list({ title: text, views: count }),
  }),
})

const account = {
  id: text,
  nickname: nullable(text),
  email: text,
  createdAt: time,
  lastSeenAt: nullable(time),
}

// off 和 none 只认 usage 一个字段；on 才要求其余字段
const usage =
  (on: Check): Check =>
  (v) =>
    isObject(v) && (v.usage === 'off' || v.usage === 'none' || (v.usage === 'on' && on(v)))

const siteStatus = oneOf('ok', 'not_ready', 'unavailable')

const isUserList = shape({
  items: list({
    ...account,
    secretary: nullable(usage(shape({ activeDays: count, messages: count }))),
    blog: nullable(shape({ publishedPosts: count, likesAndFavorites: count })),
  }),
  page: count,
  pageSize: between(1, Number.MAX_SAFE_INTEGER),
  total: count,
  secretaryStatus: siteStatus,
  blogStatus: siteStatus,
})

const isUsage = usage(
  shape({
    actions: list({ label: text, count }),
    commonHours: each(between(0, 23)),
    platforms: shape({ android: count, ios: count, web: count }),
    inputs: shape({ text: count, voice: count }),
    daysPerWeek: count,
    plugins: shape({ builtin: each(text), others: count }),
    steps: list({ at: time, text }),
    stepsTruncated: flag,
  }),
)

const secretaryDetail: Check = (v) =>
  isObject(v) &&
  (v.status === 'not_ready' || v.status === 'unavailable' || (v.status === 'ok' && isUsage(v)))

const isUserDetail = shape({
  user: shape(account),
  secretary: secretaryDetail,
  blog: block({
    penName: nullable(text),
    publishedPosts: count,
    likesAndFavorites: count,
    published: list({ at: time }),
    pending: list({ at: time }),
  }),
})

export function createAdminApi({
  timeoutMs = 15000,
  fetchImpl,
}: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}) {
  // body 有值时用 POST：账号编号只放在请求正文里
  async function ask<T>(path: string, check: Check, body?: object): Promise<Result<T>> {
    try {
      const response = await (fetchImpl ?? fetch)(`/api/auth/admin/${path}`, {
        ...(body && { method: 'POST', body: JSON.stringify(body) }),
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'Accept-Language': 'zh-CN',
          ...(body && { 'Content-Type': 'application/json' }),
        },
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (response.status === 404) return { kind: 'not_found' }
      const reply: unknown = await response.json()
      if (response.status === 403 && isObject(reply) && reply.mfaRequired === true) {
        return { kind: 'mfa_required' }
      }
      if (response.ok && check(reply)) return { kind: 'ok', data: reply as T }
    } catch {
      // 断网、超时、正文不是 JSON
    }
    return { kind: 'unreachable' }
  }

  return {
    async todo(): Promise<TodoResult> {
      const result = await ask<Todo>('todo', isTodo)
      return result.kind === 'ok' ? { kind: 'ok', todo: result.data } : result
    },
    overview: (days: number) => ask<Overview>(`overview?days=${days}`, isOverview),
    users: (page: number) => ask<UserList>(`users?page=${page}`, isUserList),
    user: (id: string) => ask<UserDetail>('user', isUserDetail, { id }),
  }
}
