// 子站的回复当外部输入看：只按约定挑字段重新拼一份，任何一处不合格整块不要
const LIST_LIMIT = 50
const TEXT_LIMIT = 200
const ISO_INSTANT = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/
// 会拼进博客的网址
const SUBMISSION_ID = /^[A-Za-z0-9-]{1,200}$/

export interface SecretaryTodo {
  plugins: { name: string; authorName: string | null; submittedAt: string; isUpdate: boolean }[]
  pluginsTotal: number
  reports: { name: string; count: number; latestAt: string }[]
  reportsTotal: number
}

export interface BlogTodo {
  posts: { id: string; title: string; penName: string; submittedAt: string; isUpdate: boolean }[]
  postsTotal: number
  profiles: { penName: string; proposedPenName: string; submittedAt: string }[]
  profilesTotal: number
  commentsTotal?: number
}

class Invalid extends Error {}

type Fields = Record<string, unknown>

function must<T>(ok: boolean, value: unknown): T {
  if (!ok) throw new Invalid()
  return value as T
}

const object = (value: unknown): Fields =>
  must(typeof value === 'object' && value !== null && !Array.isArray(value), value)

function text(value: unknown): string {
  const full = must<string>(typeof value === 'string', value)
  // 按码点截，代理对不会被切成两半
  return full.length <= TEXT_LIMIT ? full : [...full].slice(0, TEXT_LIMIT).join('')
}

const count = (value: unknown): number =>
  must(Number.isSafeInteger(value) && (value as number) >= 0, value)

const flag = (value: unknown): boolean => must(typeof value === 'boolean', value)

function instant(value: unknown): string {
  return must(
    typeof value === 'string' && ISO_INSTANT.test(value) && !Number.isNaN(Date.parse(value)),
    value,
  )
}

const list = <T>(value: unknown, item: (fields: Fields) => T): T[] =>
  must<unknown[]>(Array.isArray(value), value)
    .slice(0, LIST_LIMIT)
    .map((entry) => item(object(entry)))

function parser<T>(read: (fields: Fields) => T) {
  return (body: unknown): T | null => {
    try {
      return read(object(body))
    } catch (error) {
      if (error instanceof Invalid) return null
      throw error
    }
  }
}

export const parseSecretaryTodo = parser<SecretaryTodo>((body) => ({
  plugins: list(body.plugins, (item) => ({
    name: text(item.name),
    authorName: item.authorName === null ? null : text(item.authorName),
    submittedAt: instant(item.submittedAt),
    isUpdate: flag(item.isUpdate),
  })),
  pluginsTotal: count(body.pluginsTotal),
  reports: list(body.reports, (item) => ({
    name: text(item.name),
    count: count(item.count),
    latestAt: instant(item.latestAt),
  })),
  reportsTotal: count(body.reportsTotal),
}))

export const parseBlogTodo = parser<BlogTodo>((body) => ({
  posts: list(body.posts, (item) => ({
    id: must<string>(typeof item.id === 'string' && SUBMISSION_ID.test(item.id), item.id),
    title: text(item.title),
    penName: text(item.penName),
    submittedAt: instant(item.submittedAt),
    isUpdate: flag(item.isUpdate),
  })),
  postsTotal: count(body.postsTotal),
  profiles: list(body.profiles, (item) => ({
    penName: text(item.penName),
    proposedPenName: text(item.proposedPenName),
    submittedAt: instant(item.submittedAt),
  })),
  profilesTotal: count(body.profilesTotal),
  ...(body.commentsTotal !== undefined && { commentsTotal: count(body.commentsTotal) }),
}))
