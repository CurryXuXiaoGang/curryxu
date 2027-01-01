// 统计的回复，字段见 docs/contracts/owner-console.md 2.2 到 2.5
import {
  array,
  count,
  date,
  type Fields,
  flag,
  instant,
  list,
  must,
  object,
  parser,
  text,
  values,
  within,
} from './parse-fields'

const DAYS = 90
const ACTIONS = 8
const HOUR_CELLS = 7 * 24
const COMMON_HOURS = 3
const STEPS = 200
const TOP_POSTS = 5

export interface SecretaryOverview {
  activeYesterday: number
  active7d: number
  retention7d: { kept: number; cohort: number }
  daily: { date: string; users: number }[]
  actions: { label: string; users: number }[]
  hours: { weekday: number; hour: number; users: number }[]
}

// 关掉了统计或没有记录：除 usage 外什么都不留
interface NoUsage {
  usage: 'off' | 'none'
}

export type SecretaryRow = NoUsage | { usage: 'on'; activeDays: number; messages: number }

export type SecretaryUser =
  | NoUsage
  | {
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

export interface BlogOverview {
  /** null：还没开始记 */
  since: string | null
  daily: { date: string; views: number }[]
  views: number
  topPosts: { title: string; views: number }[]
}

export interface BlogRow {
  publishedPosts: number
  likesAndFavorites: number
}

export interface BlogUser extends BlogRow {
  penName: string | null
  published: { at: string }[]
  pending: { at: string }[]
}

export const parseSecretaryOverview = parser<SecretaryOverview>((body) => {
  const retention = object(body.retention7d)
  return {
    activeYesterday: count(body.activeYesterday),
    active7d: count(body.active7d),
    retention7d: { kept: count(retention.kept), cohort: count(retention.cohort) },
    daily: list(body.daily, (day) => ({ date: date(day.date), users: count(day.users) }), DAYS),
    actions: list(
      body.actions,
      (item) => ({ label: text(item.label), users: count(item.users) }),
      ACTIONS,
    ),
    hours: list(
      body.hours,
      (cell) => ({
        weekday: within(cell.weekday, 1, 7),
        hour: within(cell.hour, 0, 23),
        users: count(cell.users),
      }),
      HOUR_CELLS,
    ),
  }
})

function usageOf(fields: Fields): 'off' | 'none' | 'on' {
  const { usage } = fields
  return must(usage === 'off' || usage === 'none' || usage === 'on', usage)
}

function secretaryRow(fields: Fields): SecretaryRow {
  const usage = usageOf(fields)
  if (usage !== 'on') return { usage }
  return { usage, activeDays: count(fields.activeDays), messages: count(fields.messages) }
}

export const parseSecretaryUser = parser<SecretaryUser>((body) => {
  const usage = usageOf(body)
  if (usage !== 'on') return { usage }
  const platforms = object(body.platforms)
  const inputs = object(body.inputs)
  const plugins = object(body.plugins)
  return {
    usage,
    actions: list(
      body.actions,
      (item) => ({ label: text(item.label), count: count(item.count) }),
      ACTIONS,
    ),
    commonHours: values(body.commonHours, (hour) => within(hour, 0, 23), COMMON_HOURS),
    platforms: {
      android: count(platforms.android),
      ios: count(platforms.ios),
      web: count(platforms.web),
    },
    inputs: { text: count(inputs.text), voice: count(inputs.voice) },
    daysPerWeek: count(body.daysPerWeek),
    plugins: { builtin: values(plugins.builtin, text), others: count(plugins.others) },
    steps: list(body.steps, (step) => ({ at: instant(step.at), text: text(step.text) }), STEPS),
    // 这里自己截掉了的也要告诉页面
    stepsTruncated: flag(body.stepsTruncated) || array(body.steps).length > STEPS,
  }
})

export const parseBlogOverview = parser<BlogOverview>((body) => ({
  since: body.since === null ? null : date(body.since),
  daily: list(body.daily, (day) => ({ date: date(day.date), views: count(day.views) }), DAYS),
  views: count(body.views),
  topPosts: list(
    body.topPosts,
    (post) => ({ title: text(post.title), views: count(post.views) }),
    TOP_POSTS,
  ),
}))

function blogRow(fields: Fields): BlogRow {
  return {
    publishedPosts: count(fields.publishedPosts),
    likesAndFavorites: count(fields.likesAndFavorites),
  }
}

export const parseBlogUser = parser<BlogUser>((body) => ({
  penName: body.penName === null ? null : text(body.penName),
  ...blogRow(body),
  published: list(body.published, (item) => ({ at: instant(item.at) })),
  pending: list(body.pending, (item) => ({ at: instant(item.at) })),
}))

// 只按问过的编号取；没给的编号不在结果里
function rows<T>(body: Fields, ids: string[], row: (fields: Fields) => T): Map<string, T> {
  const users = object(body.users)
  return new Map(
    ids.filter((id) => Object.hasOwn(users, id)).map((id) => [id, row(object(users[id]))]),
  )
}

// 秘书每个编号都该有一项，缺了整块不要
export const parseSecretaryRows = (ids: string[]) =>
  parser((body) => {
    const found = rows(body, ids, secretaryRow)
    return must<{ rows: Map<string, SecretaryRow> }>(found.size === ids.length, { rows: found })
  })

// 博客缺了哪个，只有那个人写「查不到」
export const parseBlogRows = (ids: string[]) =>
  parser((body) => ({ rows: rows(body, ids, blogRow) }))
