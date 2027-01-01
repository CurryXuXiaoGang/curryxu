import { createHash, randomBytes } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SiteReply } from '../../src/admin/site-client'
import { captureOutput } from '../capture-output'
import { FakeSiteClient } from './fake-site-client'
import { startTestApp, type TestApp } from './harness'

const OWNER = '1000001'
const ALICE = '1000002'
const BOB = '1000003'
const AT = '2027-01-01T03:04:05Z'
// 假子站按地址里的片段认请求
const SECRETARY = 'localhost:5173'
const BLOG = 'localhost:3001'

const ok = (body: unknown) => async (): Promise<SiteReply> => ({ ok: true, body })
const failed = (httpStatus: number) => async (): Promise<SiteReply> => ({ ok: false, httpStatus })

const secretaryOverview = {
  activeYesterday: 1,
  active7d: 2,
  retention7d: { kept: 1, cohort: 3 },
  daily: [{ date: '2026-12-31', users: 2 }],
  actions: [{ label: '聊天', users: 2 }],
  hours: [{ weekday: 1, hour: 8, users: 1 }],
}
const blogOverview = {
  since: '2026-12-01',
  daily: [{ date: '2026-12-31', views: 7 }],
  views: 7,
  topPosts: [{ title: '第一篇', views: 100 }],
}
const secretaryRows = {
  users: {
    [OWNER]: { usage: 'on', activeDays: 20, messages: 64 },
    [ALICE]: { usage: 'off', activeDays: 9, messages: 9, plugins: ['记账'] },
    [BOB]: { usage: 'none' },
  },
}
const blogRows = {
  users: {
    [OWNER]: { publishedPosts: 2, likesAndFavorites: 5, email: 'leak@example.com' },
    [ALICE]: { publishedPosts: 0, likesAndFavorites: 0 },
  },
}
const secretaryUser = {
  usage: 'on',
  actions: [{ label: '聊天', count: 5 }],
  commonHours: [8],
  platforms: { android: 1, ios: 0, web: 2 },
  inputs: { text: 3, voice: 4 },
  daysPerWeek: 5,
  plugins: { builtin: ['记账'], others: 1 },
  steps: [{ at: AT, text: '打开了网页版' }],
  stepsTruncated: false,
}
const blogUser = {
  penName: '某笔名',
  publishedPosts: 2,
  likesAndFavorites: 5,
  published: [{ at: AT }],
  pending: [],
}

const site = new FakeSiteClient()
let testApp: TestApp
let token: string

beforeAll(async () => {
  testApp = await startTestApp({ config: { ownerAccountId: OWNER }, siteClient: site })
})
afterAll(async () => {
  await testApp?.close()
})
beforeEach(async () => {
  site.reset()
  await testApp.dataSource.query('TRUNCATE users CASCADE')
  await insertUser(OWNER, 'owner@example.com', '2026-01-01T00:00:00Z', '站长')
  await insertUser(ALICE, 'alice@example.com', '2026-02-01T00:00:00Z', null)
  await insertUser(BOB, 'b@example.com', '2026-03-01T00:00:00Z', '阿波')
  token = await insertSession(OWNER, '2026-12-20T00:00:00Z')
})
afterEach(() => vi.restoreAllMocks())

async function insertUser(id: string, email: string, createdAt: string, nickname: string | null) {
  await testApp.dataSource.query(
    `INSERT INTO users (id, email, password_hash, nickname, created_at) VALUES ($1, $2, 'x', $3, $4)`,
    [id, email, nickname, createdAt],
  )
}

async function insertSession(userId: string, updatedAt: string): Promise<string> {
  const value = randomBytes(32).toString('base64url')
  await testApp.dataSource.query(
    `INSERT INTO auth_sessions (user_id, token_hash, expires_at, mfa_at, updated_at)
     VALUES ($1, $2, $3, now(), $4)`,
    [
      userId,
      createHash('sha256').update(value).digest('hex'),
      new Date(testApp.clock.now().getTime() + 60_000),
      updatedAt,
    ],
  )
  return value
}

type Json = Record<string, unknown>

async function get(path: string): Promise<Json> {
  const res = await testApp.http
    .get(`/api/auth/admin/${path}`)
    .set('Cookie', `cx_refresh=${token}`)
    .expect(200)
  return res.body as Json
}

const lookUp = (id: string) =>
  testApp.http.post('/api/auth/admin/user').set('Cookie', `cx_refresh=${token}`).send({ id })

const claimsOf = (jwt: string) =>
  JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()) as Json

const asked = () =>
  site.asked
    .map((q) => ({ url: q.url, body: q.body, aud: claimsOf(q.token).aud }))
    .sort((a, b) => a.url.localeCompare(b.url))

const SECRETARY_BASE = 'http://localhost:5173/api/internal/owner/'
const BLOG_BASE = 'http://localhost:3001/api/v1/internal/owner/'

describe('概况', () => {
  it.each([
    ['overview', 30],
    ['overview?days=7', 7],
    ['overview?days=90', 90],
  ])('%s：两站各问一次，带 days', async (path, days) => {
    await get(path)
    expect(asked()).toStrictEqual([
      { url: `${BLOG_BASE}overview?days=${days}`, body: undefined, aud: 'blog-owner' },
      { url: `${SECRETARY_BASE}overview?days=${days}`, body: undefined, aud: 'mysecretary-owner' },
    ])
  })

  it('范围到昨天，注册人数自己数', async () => {
    const now = testApp.clock.now().getTime()
    const beijing = (ms: number) => new Date(ms + 8 * 3600_000).toISOString().slice(0, 10)
    await testApp.dataSource.query(`UPDATE users SET created_at = $2 WHERE id = $1`, [
      BOB,
      new Date(now - 24 * 3600_000),
    ])
    site.answers = { [SECRETARY]: ok(secretaryOverview), [BLOG]: ok(blogOverview) }

    expect(await get('overview?days=7')).toStrictEqual({
      from: beijing(now - 7 * 24 * 3600_000),
      to: beijing(now - 24 * 3600_000),
      users: { total: 3, new: 1 },
      secretary: { status: 'ok', ...secretaryOverview },
      blog: { status: 'ok', ...blogOverview },
    })
  })

  it.each<[string, () => Promise<SiteReply>, string]>([
    ['404', failed(404), 'not_ready'],
    ['503', failed(503), 'unavailable'],
    ['超时', async () => ({ ok: false, errorName: 'TimeoutError' }), 'unavailable'],
    ['坏回复', ok({ ...secretaryOverview, hours: [{ weekday: 0 }] }), 'unavailable'],
    ['取数代码抛错', () => Promise.reject(new Error('boom')), 'unavailable'],
  ])('秘书 %s：只有它那一块给状态，博客和人数照常', async (_name, answer, status) => {
    site.answers = { [SECRETARY]: answer, [BLOG]: ok(blogOverview) }
    const body = await get('overview')
    expect(body.secretary).toStrictEqual({ status })
    expect(body.blog).toStrictEqual({ status: 'ok', ...blogOverview })
    expect(body.users).toMatchObject({ total: 3 })
  })
})

describe('名单', () => {
  beforeEach(() => {
    site.answers = { [SECRETARY]: ok(secretaryRows), [BLOG]: ok(blogRows) }
  })

  it('新的在前，邮箱遮好，两站各问一次带这一页的编号', async () => {
    await insertSession(ALICE, '2026-12-31T00:00:00Z')

    expect(await get('users')).toStrictEqual({
      items: [
        {
          id: BOB,
          nickname: '阿波',
          email: '***@example.com',
          createdAt: '2026-03-01T00:00:00.000Z',
          lastSeenAt: null,
          secretary: { usage: 'none' },
          // 博客没给这个编号
          blog: null,
        },
        {
          id: ALICE,
          nickname: null,
          email: 'al***@example.com',
          createdAt: '2026-02-01T00:00:00.000Z',
          lastSeenAt: '2026-12-31T00:00:00.000Z',
          secretary: { usage: 'off' },
          blog: { publishedPosts: 0, likesAndFavorites: 0 },
        },
        {
          id: OWNER,
          nickname: '站长',
          email: 'ow***@example.com',
          createdAt: '2026-01-01T00:00:00.000Z',
          lastSeenAt: '2026-12-20T00:00:00.000Z',
          secretary: { usage: 'on', activeDays: 20, messages: 64 },
          blog: { publishedPosts: 2, likesAndFavorites: 5 },
        },
      ],
      page: 1,
      pageSize: 50,
      total: 3,
      secretaryStatus: 'ok',
      blogStatus: 'ok',
    })
    const body = { ids: [BOB, ALICE, OWNER] }
    expect(asked()).toStrictEqual([
      { url: `${BLOG_BASE}users`, body, aud: 'blog-owner' },
      { url: `${SECRETARY_BASE}users`, body, aud: 'mysecretary-owner' },
    ])
  })

  it('秘书缺一个编号：秘书整栏读不出来，博客照常', async () => {
    const rest = Object.entries(secretaryRows.users).filter(([id]) => id !== BOB)
    site.answers[SECRETARY] = ok({ users: Object.fromEntries(rest) })

    const body = await get('users')

    expect(body.secretaryStatus).toBe('unavailable')
    expect(body.blogStatus).toBe('ok')
    expect((body.items as Json[]).map((item) => item.secretary)).toEqual([null, null, null])
  })

  it('博客没接上：那一栏是 null', async () => {
    site.answers = { [SECRETARY]: ok(secretaryRows) }

    const body = await get('users')

    expect(body).toMatchObject({ secretaryStatus: 'ok', blogStatus: 'not_ready' })
    expect((body.items as Json[]).map((item) => item.blog)).toEqual([null, null, null])
  })

  it('超出范围的页：空名单，总数照给，不问子站', async () => {
    expect(await get('users?page=9')).toStrictEqual({
      items: [],
      page: 9,
      pageSize: 50,
      total: 3,
      secretaryStatus: 'ok',
      blogStatus: 'ok',
    })
    expect(site.asked).toEqual([])
  })

  it('人多了也是同样几条查询、每站只问一次', async () => {
    const queries = vi.spyOn(testApp.dataSource, 'query')
    await get('users')
    const few = queries.mock.calls.length
    await testApp.dataSource.query(
      `INSERT INTO users (email, password_hash)
       SELECT 'n' || n || '@example.com', 'x' FROM generate_series(1, 60) AS n`,
    )
    queries.mockClear()
    site.reset()

    const body = await get('users')

    expect(body.items).toHaveLength(50)
    expect(queries.mock.calls).toHaveLength(few)
    expect(few).toBe(3)
    expect(site.asked).toHaveLength(2)
  })
})

describe('一个用户', () => {
  beforeEach(() => {
    site.answers = { [SECRETARY]: ok(secretaryUser), [BLOG]: ok(blogUser) }
  })

  it('账号信息和两块；最近登录取最晚的会话', async () => {
    await insertSession(ALICE, '2026-12-20T00:00:00Z')
    await insertSession(ALICE, '2026-12-31T00:00:00Z')

    const res = await lookUp(ALICE).expect(200)

    expect(res.body).toStrictEqual({
      user: {
        id: ALICE,
        nickname: null,
        email: 'al***@example.com',
        createdAt: '2026-02-01T00:00:00.000Z',
        lastSeenAt: '2026-12-31T00:00:00.000Z',
      },
      secretary: { status: 'ok', ...secretaryUser },
      blog: { status: 'ok', ...blogUser },
    })
    expect(asked()).toStrictEqual([
      { url: `${BLOG_BASE}user`, body: { id: ALICE }, aud: 'blog-owner' },
      { url: `${SECRETARY_BASE}user`, body: { id: ALICE }, aud: 'mysecretary-owner' },
    ])
  })

  it('没有会话：最近登录是 null', async () => {
    const res = await lookUp(BOB).expect(200)
    expect(res.body).toMatchObject({ user: { lastSeenAt: null } })
  })

  it('关掉统计的人子站多给了东西：只留 usage', async () => {
    site.answers[SECRETARY] = ok({ ...secretaryUser, usage: 'off' })
    const res = await lookUp(ALICE).expect(200)
    expect((res.body as Json).secretary).toStrictEqual({ status: 'ok', usage: 'off' })
  })

  it('秘书出错：那一块读不出来，账号和博客照常', async () => {
    site.answers[SECRETARY] = failed(500)
    const res = await lookUp(ALICE).expect(200)
    expect(res.body).toMatchObject({
      user: { id: ALICE },
      secretary: { status: 'unavailable' },
      blog: { status: 'ok' },
    })
  })

  it.each(['999', '9999999999999999999'])('没有这个账号 %s：404，不问子站', async (id) => {
    await lookUp(id).expect(404)
    expect(site.asked).toEqual([])
  })
})

describe('只读，不保存，不记录', () => {
  const answers = () => {
    site.answers = {
      [`${SECRETARY_BASE}overview`]: ok(secretaryOverview),
      [`${BLOG_BASE}overview`]: ok(blogOverview),
      [`${SECRETARY_BASE}users`]: ok(secretaryRows),
      [`${BLOG_BASE}users`]: ok(blogRows),
      [`${SECRETARY_BASE}user`]: ok(secretaryUser),
      [`${BLOG_BASE}user`]: ok(blogUser),
    }
  }

  async function callAll() {
    const responses = []
    for (const path of ['overview', 'users']) {
      responses.push(
        await testApp.http.get(`/api/auth/admin/${path}`).set('Cookie', `cx_refresh=${token}`),
      )
    }
    responses.push(await lookUp(ALICE))
    return responses
  }

  const rows = async () => ({
    users: await testApp.dataSource.query('SELECT * FROM users ORDER BY id'),
    sessions: await testApp.dataSource.query('SELECT * FROM auth_sessions ORDER BY id'),
  })

  it('三个接口调一遍：两张表逐字不变，不写 Cookie，no-store，什么都不记', async () => {
    answers()
    const before = await rows()
    const output = captureOutput()
    const responses = await callAll()
    const logged = output.text()
    vi.restoreAllMocks()

    expect(logged).toBe('')
    expect(await rows()).toStrictEqual(before)
    for (const res of responses) {
      expect(res.status).toBe(200)
      expect(res.headers['set-cookie']).toBeUndefined()
      expect(res.headers['cache-control']).toBe('no-store')
    }
  })

  it('响应里没有完整邮箱和约定外的字段', async () => {
    answers()
    const text = (await callAll()).map((res) => res.text).join('')

    for (const secret of [
      'owner@example.com',
      'alice@example.com',
      'b@example.com"',
      'leak@',
      'password',
      'status":1',
      'language',
      'terms',
    ]) {
      expect(text).not.toContain(secret)
    }
  })

  it.each<[string, () => Promise<SiteReply>, object]>([
    ['500', failed(500), { httpStatus: 500 }],
    ['超时', async () => ({ ok: false, errorName: 'TimeoutError' }), { errorName: 'TimeoutError' }],
    ['回复不合格', ok({ usage: '不该出现在日志里的话' }), { errorName: 'InvalidReply' }],
  ])('查一个人时秘书%s：日志恰一行，只有事件名、站名和原因', async (_name, answer, reason) => {
    site.answers = { [SECRETARY]: answer, [BLOG]: ok(blogUser) }
    const output = captureOutput()
    await lookUp(ALICE).expect(200)
    const lines = output.lines()
    vi.restoreAllMocks()

    expect(lines).toHaveLength(1)
    const entry = JSON.parse(lines[0]) as { message: object }
    expect(entry.message).toStrictEqual({
      event: 'owner_query_failed',
      site: 'secretary',
      ...reason,
    })
    for (const secret of [ALICE, OWNER, 'alice', '不该出现', site.asked[0].token, 'Bearer']) {
      expect(lines[0]).not.toContain(secret)
    }
  })
})
