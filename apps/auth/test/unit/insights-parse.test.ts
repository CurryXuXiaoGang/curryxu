import { describe, expect, it } from 'vitest'
import {
  parseBlogOverview,
  parseBlogRows,
  parseBlogUser,
  parseSecretaryOverview,
  parseSecretaryRows,
  parseSecretaryUser,
} from '../../src/admin/insights-parse'

const AT = '2027-01-01T03:04:05Z'
const times = <T>(n: number, item: T): T[] => Array.from({ length: n }, () => item)

const day = { date: '2026-12-31', users: 2 }
const hour = { weekday: 1, hour: 8, users: 1 }
const overview = {
  activeYesterday: 1,
  active7d: 2,
  retention7d: { kept: 1, cohort: 3 },
  daily: [day],
  actions: [{ label: '聊天', users: 2 }],
  hours: [hour],
}

const userOn = {
  usage: 'on',
  actions: [{ label: '聊天', count: 5 }],
  commonHours: [8, 22],
  platforms: { android: 1, ios: 0, web: 2 },
  inputs: { text: 3, voice: 4 },
  daysPerWeek: 5,
  plugins: { builtin: ['记账'], others: 1 },
  steps: [{ at: AT, text: '打开了网页版' }],
  stepsTruncated: false,
}

const blogOverview = {
  since: '2026-12-01',
  daily: [{ date: '2026-12-31', views: 7 }],
  views: 7,
  topPosts: [{ title: '第一篇', views: 100 }],
}

const blogUser = {
  penName: null,
  publishedPosts: 2,
  likesAndFavorites: 5,
  published: [{ at: AT }],
  pending: [],
}

// 每一层都多塞一个约定外的字段
function withExtras(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withExtras)
  if (typeof value !== 'object' || value === null) return value
  return {
    ...Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withExtras(item)])),
    email: 'x@example.com',
  }
}

describe('子站多给的字段一律不带出来', () => {
  it.each<[string, (body: unknown) => unknown, object]>([
    ['秘书概况', parseSecretaryOverview, overview],
    ['秘书一个人', parseSecretaryUser, userOn],
    ['博客概况', parseBlogOverview, blogOverview],
    ['博客一个人', parseBlogUser, blogUser],
  ])('%s', (_name, parse, body) => {
    expect(parse(withExtras(body))).toStrictEqual(body)
  })

  it('两站的名单：只挑问过的编号和约定的字段', () => {
    const secretary = {
      users: {
        '1': { usage: 'on', activeDays: 20, messages: 64 },
        '2': { usage: 'none' },
        '3': { usage: 'off' },
        '4': { usage: 'on', activeDays: 1, messages: 1 },
      },
    }
    expect(parseSecretaryRows(['1', '2', '3'])(withExtras(secretary))).toStrictEqual({
      rows: new Map<string, unknown>([
        ['1', { usage: 'on', activeDays: 20, messages: 64 }],
        ['2', { usage: 'none' }],
        ['3', { usage: 'off' }],
      ]),
    })
    const blog = { users: { '1': { publishedPosts: 2, likesAndFavorites: 5 } } }
    expect(parseBlogRows(['1'])(withExtras(blog))).toStrictEqual({
      rows: new Map([['1', { publishedPosts: 2, likesAndFavorites: 5 }]]),
    })
  })
})

describe('关掉统计或没有记录的人只留 usage', () => {
  it.each(['off', 'none'])('%s 带着多余的字段', (usage) => {
    const body = { ...userOn, usage, activeDays: 3, messages: 'junk' }
    expect(parseSecretaryUser(body)).toStrictEqual({ usage })
    expect(parseSecretaryRows(['1'])({ users: { '1': body } })).toStrictEqual({
      rows: new Map([['1', { usage }]]),
    })
  })

  it.each([undefined, 'ON', 'unknown', true])('usage 是 %j → 不合格', (usage) => {
    expect(parseSecretaryUser({ ...userOn, usage })).toBeNull()
  })
})

describe('名单缺编号', () => {
  it('秘书缺一个：整块不要', () => {
    expect(parseSecretaryRows(['1', '2'])({ users: { '1': { usage: 'none' } } })).toBeNull()
  })

  it('博客缺的那个不在结果里，其余照常', () => {
    const body = { users: { '2': { publishedPosts: 0, likesAndFavorites: 0 } } }
    expect(parseBlogRows(['1', '2'])(body)).toStrictEqual({
      rows: new Map([['2', { publishedPosts: 0, likesAndFavorites: 0 }]]),
    })
  })

  it('原型上的名字不算给了', () => {
    expect(parseSecretaryRows(['constructor'])({ users: {} })).toBeNull()
  })

  it.each([
    ['秘书', parseSecretaryRows(['1'])],
    ['博客', parseBlogRows(['1'])],
  ])('%s给了这个编号但值不合格：整块不要', (_name, parse) => {
    expect(parse({ users: { '1': null } })).toBeNull()
    expect(parse({})).toBeNull()
    expect(parse({ users: [] })).toBeNull()
  })
})

describe('超过上限的列表截到上限', () => {
  it('秘书概况', () => {
    const found = parseSecretaryOverview({
      ...overview,
      daily: times(91, day),
      actions: times(9, overview.actions[0]),
      hours: times(169, hour),
    })
    expect(found?.daily).toHaveLength(90)
    expect(found?.actions).toHaveLength(8)
    expect(found?.hours).toHaveLength(168)
  })

  it('秘书一个人', () => {
    const found = parseSecretaryUser({
      ...userOn,
      actions: times(9, userOn.actions[0]),
      commonHours: [1, 2, 3, 4],
      plugins: { builtin: times(51, '记账'), others: 0 },
      steps: times(201, userOn.steps[0]),
    })
    expect(found).toMatchObject({ commonHours: [1, 2, 3], stepsTruncated: true })
    if (found?.usage !== 'on') throw new Error('应当是 on')
    expect(found.actions).toHaveLength(8)
    expect(found.plugins.builtin).toHaveLength(50)
    expect(found.steps).toHaveLength(200)
  })

  it('正好 200 步不算截过', () => {
    const found = parseSecretaryUser({ ...userOn, steps: times(200, userOn.steps[0]) })
    expect(found).toMatchObject({ stepsTruncated: false })
  })

  it('博客', () => {
    const summary = parseBlogOverview({
      ...blogOverview,
      daily: times(91, blogOverview.daily[0]),
      topPosts: times(6, blogOverview.topPosts[0]),
    })
    expect(summary?.daily).toHaveLength(90)
    expect(summary?.topPosts).toHaveLength(5)
    const user = parseBlogUser({
      ...blogUser,
      published: times(51, { at: AT }),
      pending: times(51, { at: AT }),
    })
    expect(user?.published).toHaveLength(50)
    expect(user?.pending).toHaveLength(50)
  })

  it('步骤句子按 200 个字截断', () => {
    const found = parseSecretaryUser({ ...userOn, steps: [{ at: AT, text: '好'.repeat(201) }] })
    expect(found).toMatchObject({ steps: [{ at: AT, text: '好'.repeat(200) }] })
  })
})

describe('日期和钟点越界 → 不合格', () => {
  it.each([
    ['星期 0', { hours: [{ ...hour, weekday: 0 }] }],
    ['星期 8', { hours: [{ ...hour, weekday: 8 }] }],
    ['24 点', { hours: [{ ...hour, hour: 24 }] }],
    ['-1 点', { hours: [{ ...hour, hour: -1 }] }],
    ['13 月', { daily: [{ ...day, date: '2026-13-01' }] }],
    ['2 月 30 日', { daily: [{ ...day, date: '2026-02-30' }] }],
    ['带时刻', { daily: [{ ...day, date: AT }] }],
    ['人数是小数', { daily: [{ ...day, users: 1.5 }] }],
    ['人数是负数', { active7d: -1 }],
    ['数字写成字符串', { activeYesterday: '1' }],
    ['缺留存', { retention7d: undefined }],
  ])('秘书概况：%s', (_name, change) => {
    expect(parseSecretaryOverview({ ...overview, ...change })).toBeNull()
  })

  it.each([
    ['常用钟点 24', { commonHours: [24] }],
    ['插件名不是字符串', { plugins: { builtin: [1], others: 0 } }],
    ['步骤时刻不合格', { steps: [{ at: '昨天', text: 'x' }] }],
    ['没给有没有截过', { stepsTruncated: undefined }],
  ])('秘书一个人：%s', (_name, change) => {
    expect(parseSecretaryUser({ ...userOn, ...change })).toBeNull()
  })

  it.each([
    ['开始日期不合格', { since: '2026-13-01' }],
    ['没给开始日期', { since: undefined }],
    ['某天日期不合格', { daily: [{ date: '12-31', views: 1 }] }],
  ])('博客概况：%s', (_name, change) => {
    expect(parseBlogOverview({ ...blogOverview, ...change })).toBeNull()
  })

  it('还没开始记：since 是 null', () => {
    const body = { since: null, daily: [], views: 0, topPosts: [] }
    expect(parseBlogOverview(body)).toStrictEqual(body)
  })

  it.each([null, 'text', [], 1])('整个回复是 %j', (body) => {
    for (const parse of [parseSecretaryOverview, parseSecretaryUser, parseBlogOverview]) {
      expect(parse(body)).toBeNull()
    }
  })
})
