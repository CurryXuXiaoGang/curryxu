import type { Todo } from './types'

export type TodoResult =
  { kind: 'ok'; todo: Todo } | { kind: 'not_found' | 'mfa_required' | 'unreachable' }

type Check = (value: unknown) => boolean

const text: Check = (v) => typeof v === 'string'
const count: Check = (v) => Number.isInteger(v) && (v as number) >= 0
const flag: Check = (v) => typeof v === 'boolean'
const time: Check = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v))
const optional =
  (check: Check): Check =>
  (v) =>
    v === undefined || check(v)

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

const shape =
  (fields: Record<string, Check>): Check =>
  (v) =>
    isObject(v) && Object.entries(fields).every(([key, check]) => check(v[key]))

const list = (fields: Record<string, Check>): Check => {
  const item = shape(fields)
  return (v) => Array.isArray(v) && v.every(item)
}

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

export function createAdminApi({
  timeoutMs = 15000,
  fetchImpl,
}: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}) {
  return {
    async todo(): Promise<TodoResult> {
      try {
        const response = await (fetchImpl ?? fetch)('/api/auth/admin/todo', {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'Accept-Language': 'zh-CN' },
          signal: AbortSignal.timeout(timeoutMs),
        })
        if (response.status === 404) return { kind: 'not_found' }
        const body: unknown = await response.json()
        if (response.status === 403 && isObject(body) && body.mfaRequired === true) {
          return { kind: 'mfa_required' }
        }
        if (response.ok && isTodo(body)) return { kind: 'ok', todo: body as Todo }
      } catch {
        // 断网、超时、正文不是 JSON
      }
      return { kind: 'unreachable' }
    },
  }
}
