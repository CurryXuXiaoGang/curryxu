import { count, flag, instant, list, must, parser, text } from './parse-fields'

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
