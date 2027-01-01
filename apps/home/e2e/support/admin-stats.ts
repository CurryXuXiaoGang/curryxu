// 总后台统计接口的样例，字段照 docs/contracts/owner-console.md §2.1–2.5；人名和数字都是编的
const DAY = 86_400_000
const LAST = '2026-12-31'

export const PERSON_ID = '9000001'
export const LONG_NAME = 'SuperLongNicknameWithoutAnySpaces'.repeat(2)
export const LONG_EMAIL = 'ab***@very-long-department-name.subdomain.example.com'

const dates = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    new Date(Date.parse(LAST) - (n - 1 - i) * DAY).toISOString().slice(0, 10),
  )

// 有起伏但每次一样
const wave = (i: number, base: number, swing: number) =>
  Math.max(0, Math.round(base + swing * Math.sin(i / 2.3) + (i % 5) - 2 + i / 6))

const HOURS = [0, 0, 0, 0, 0, 0, 1, 3, 4, 2, 1, 1, 2, 1, 1, 1, 1, 1, 2, 2, 3, 4, 3, 1]

function overview(days: number) {
  const range = dates(days)
  const views = range.map((date, i) => ({ date, views: wave(i, 30, 9) }))
  return {
    from: range[0],
    to: LAST,
    users: { total: 23, new: 6 },
    secretary: {
      status: 'ok',
      activeYesterday: 9,
      active7d: 14,
      retention7d: { kept: 4, cohort: 6 },
      daily: range.map((date, i) => ({ date, users: wave(i, 5, 2) })),
      actions: [
        { label: '聊天', users: 13 },
        { label: '勾掉任务', users: 11 },
        { label: '看日历', users: 9 },
        { label: '语音输入', users: 5 },
        { label: '看复盘', users: 4 },
      ],
      hours: Array.from({ length: 7 * 24 }, (_, i) => {
        const [day, hour] = [Math.floor(i / 24), i % 24]
        const users = HOURS[hour] - (day > 4 && hour < 10 ? 2 : 0)
        return { weekday: day + 1, hour, users }
      }).filter((cell) => cell.users > 0),
    },
    blog: {
      status: 'ok',
      daily: views,
      since: '2026-01-01',
      views: views.reduce((sum, day) => sum + day.views, 0),
      topPosts: [
        { title: '搭建个人网站（上）', views: 412 },
        { title: '搭建个人网站（下）', views: 305 },
        { title: '用好 Claude', views: 168 },
        { title: '第一篇', views: 97 },
      ],
    },
  }
}

const person = (id: string, nickname: string | null, email: string) => ({
  id,
  nickname,
  email,
  createdAt: '2026-12-04T20:00:00Z',
  lastSeenAt: '2026-12-31T02:00:00Z',
})

const row = (
  id: string,
  nickname: string | null,
  email: string,
  secretary: object,
  posts = 0,
  likes = 0,
) => ({
  ...person(id, nickname, email),
  secretary,
  blog: { publishedPosts: posts, likesAndFavorites: likes },
})

const on = (activeDays: number, messages: number) => ({ usage: 'on', activeDays, messages })

const items = [
  row(PERSON_ID, '小林', 'li***@example.com', on(20, 64), 2, 5),
  row('9000002', '阿明', 'am***@example.com', on(16, 38), 1, 2),
  row('9000003', LONG_NAME, LONG_EMAIL, on(9, 21)),
  row('9000004', '陈同学', 'ch***@example.com', { usage: 'off' }, 0, 1),
  row('9000005', null, 'no***@example.com', { usage: 'none' }),
]

const detail = {
  user: person(PERSON_ID, '小林', 'li***@example.com'),
  secretary: {
    status: 'ok',
    usage: 'on',
    actions: [
      { label: '聊天', count: 64 },
      { label: '勾掉任务', count: 41 },
      { label: '看日历', count: 22 },
      { label: '语音输入', count: 19 },
      { label: '看复盘', count: 3 },
    ],
    commonHours: [7, 8, 21],
    platforms: { android: 58, ios: 0, web: 4 },
    inputs: { text: 45, voice: 19 },
    daysPerWeek: 5,
    plugins: { builtin: ['每日 AI 新闻'], others: 2 },
    steps: [
      { at: '2027-01-01T02:05:00Z', text: '看了日历（按天）' },
      { at: '2027-01-01T00:40:00Z', text: '勾掉了 1 个任务（比计划早 1 天）' },
      { at: '2027-01-01T00:13:00Z', text: '发了一条消息（打字，21 到 100 个字）' },
      { at: '2027-01-01T00:12:00Z', text: '打开了 App（从任务提醒进来）' },
      { at: '2026-12-31T13:30:00Z', text: '看了「日历」页' },
    ],
    stepsTruncated: false,
  },
  blog: {
    status: 'ok',
    penName: '小林',
    publishedPosts: 2,
    likesAndFavorites: 5,
    published: [{ at: '2026-12-20T02:00:00Z' }, { at: '2026-12-11T12:30:00Z' }],
    pending: [],
  },
}

export const STATS = {
  overview,
  users: { items, page: 1, pageSize: 50, total: 23, secretaryStatus: 'ok', blogStatus: 'ok' },
  user: detail,
}
