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
