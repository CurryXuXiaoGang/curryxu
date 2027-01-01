// 字段见 docs/contracts/owner-console.md §1.2、§1.3；登录服务已经按白名单裁过

export interface Submission {
  submittedAt: string
  isUpdate: boolean
}

export interface SecretaryTodo {
  plugins: (Submission & { name: string; authorName: string | null })[]
  pluginsTotal: number
  reports: { name: string; count: number; latestAt: string }[]
  reportsTotal: number
}

export interface BlogTodo {
  posts: (Submission & { id: string; title: string; penName: string })[]
  postsTotal: number
  profiles: { penName: string; proposedPenName: string; submittedAt: string }[]
  profilesTotal: number
  commentsTotal?: number
}

export type Block<T> = ({ status: 'ok' } & T) | { status: 'not_ready' | 'unavailable' }

export interface Todo {
  secretary: Block<SecretaryTodo>
  blog: Block<BlogTodo>
}

// 下面三个回复见约定 §2.1–2.5

export interface Overview {
  from: string
  to: string
  users: { total: number; new: number }
  secretary: Block<{
    activeYesterday: number
    active7d: number
    retention7d: { kept: number; cohort: number }
    daily: { date: string; users: number }[]
    actions: { label: string; users: number }[]
    hours: { weekday: number; hour: number; users: number }[]
  }>
  blog: Block<{
    daily: { date: string; views: number }[]
    since: string | null
    views: number
    topPosts: { title: string; views: number }[]
  }>
}

export interface Account {
  id: string
  nickname: string | null
  email: string
  createdAt: string
  lastSeenAt: string | null
}

export type UsageSummary =
  { usage: 'off' | 'none' } | { usage: 'on'; activeDays: number; messages: number }

export type SiteStatus = 'ok' | 'not_ready' | 'unavailable'

export interface UserList {
  items: (Account & {
    secretary: UsageSummary | null
    blog: { publishedPosts: number; likesAndFavorites: number } | null
  })[]
  page: number
  pageSize: number
  total: number
  secretaryStatus: SiteStatus
  blogStatus: SiteStatus
}

export interface Usage {
  usage: 'on'
  actions: { label: string; count: number }[]
  commonHours: number[]
  platforms: { android: number; ios: number; web: number }
  inputs: { text: number; voice: number }
  daysPerWeek: number
  plugins: { builtin: string[]; others: number }
  steps: { at: string; text: string }[]
  stepsTruncated: boolean
}

export interface UserDetail {
  user: Account
  secretary: Block<Usage | { usage: 'off' | 'none' }>
  blog: Block<{
    penName: string | null
    publishedPosts: number
    likesAndFavorites: number
    published: { at: string }[]
    pending: { at: string }[]
  }>
}
