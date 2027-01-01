import { createHash, randomBytes } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SiteReply } from '../../src/admin/site-client'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { captureOutput } from '../capture-output'
import { FakeSiteClient } from './fake-site-client'
import { startTestApp, type TestApp } from './harness'

const OWNER = '1000001'
const PATH = '/api/auth/admin/todo'
const AT = '2027-01-01T03:04:05Z'
const SECRETARY = 'localhost:5173'
const BLOG = 'localhost:3001'

const secretaryTodo = {
  plugins: [{ name: '记账插件名', authorName: '作者甲', submittedAt: AT, isUpdate: false }],
  pluginsTotal: 1,
  reports: [],
  reportsTotal: 0,
}
const blogTodo = {
  posts: [{ id: 'p1', title: '第一篇标题', penName: '某笔名', submittedAt: AT, isUpdate: false }],
  postsTotal: 1,
  profiles: [],
  profilesTotal: 0,
}

const ok = (body: unknown) => async (): Promise<SiteReply> => ({ ok: true, body })
const failed = (httpStatus: number) => async (): Promise<SiteReply> => ({ ok: false, httpStatus })

const site = new FakeSiteClient()
let testApp: TestApp
let token: string

beforeAll(async () => {
  testApp = await startTestApp({ config: { ownerAccountId: OWNER }, siteClient: site })
  await testApp.dataSource.query(
    `INSERT INTO users (id, email, password_hash, terms_version) VALUES ($1, $2, 'x', $3)`,
    [OWNER, 'owner@example.com', LEGAL_VERSION],
  )
  token = randomBytes(32).toString('base64url')
  await testApp.dataSource.query(
    `INSERT INTO auth_sessions (user_id, token_hash, expires_at, mfa_at) VALUES ($1, $2, $3, now())`,
    [
      OWNER,
      createHash('sha256').update(token).digest('hex'),
      new Date(testApp.clock.now().getTime() + 60_000),
    ],
  )
})
afterAll(async () => {
  await testApp?.close()
})
beforeEach(() => site.reset())
afterEach(() => vi.restoreAllMocks())

async function todo() {
  const res = await testApp.http.get(PATH).set('Cookie', `cx_refresh=${token}`).expect(200)
  return res.body as Record<'secretary' | 'blog', Record<string, unknown>>
}

const claimsOf = (jwt: string) =>
  JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()) as Record<string, unknown>

async function tableCounts() {
  const tables = await testApp.dataSource.query<{ tablename: string }[]>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`,
  )
  const counts: string[] = []
  for (const { tablename } of tables) {
    const [row] = await testApp.dataSource.query<{ digest: string }[]>(
      `SELECT count(*) || ':' || coalesce(md5(string_agg(t::text, ',' ORDER BY t::text)), '') AS digest
       FROM "${tablename}" t`,
    )
    counts.push(`${tablename}=${row.digest}`)
  }
  return counts
}

describe('要我做的', () => {
  it('两个站同时问，地址和受众各用各的', async () => {
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    const wait = async (): Promise<SiteReply> => {
      await held
      return { ok: false, httpStatus: 404 }
    }
    site.answers = { [SECRETARY]: wait, [BLOG]: wait }

    const pending = todo()
    await vi.waitFor(() => expect(site.asked).toHaveLength(2))
    release()
    await pending

    const byUrl = Object.fromEntries(site.asked.map((q) => [q.url, claimsOf(q.token)]))
    expect(byUrl).toMatchObject({
      'http://localhost:5173/api/internal/owner/todo': {
        aud: 'mysecretary-owner',
        sub: OWNER,
        type: 'owner.query',
      },
      'http://localhost:3001/api/v1/internal/owner/todo': {
        aud: 'blog-owner',
        sub: OWNER,
        type: 'owner.query',
      },
    })
  })

  it('两个站都回了', async () => {
    site.answers = { [SECRETARY]: ok(secretaryTodo), [BLOG]: ok(blogTodo) }
    expect(await todo()).toStrictEqual({
      secretary: { status: 'ok', ...secretaryTodo },
      blog: { status: 'ok', ...blogTodo },
    })
  })

  it('没提供接口是 not_ready，另一个站照常', async () => {
    site.answers = { [SECRETARY]: ok(secretaryTodo) }
    expect(await todo()).toStrictEqual({
      secretary: { status: 'ok', ...secretaryTodo },
      blog: { status: 'not_ready' },
    })
  })

  it.each<[string, () => Promise<SiteReply>]>([
    ['500', failed(500)],
    ['401', failed(401)],
    ['302', failed(302)],
    ['超时', async () => ({ ok: false, errorName: 'TimeoutError' })],
    ['字段不合格', ok({ ...secretaryTodo, pluginsTotal: 'many' })],
    ['取数代码抛错', () => Promise.reject(new Error('boom'))],
  ])('秘书 %s → 那一块读不出来，博客照常', async (_name, answer) => {
    site.answers = { [SECRETARY]: answer, [BLOG]: ok(blogTodo) }
    expect(await todo()).toStrictEqual({
      secretary: { status: 'unavailable' },
      blog: { status: 'ok', ...blogTodo },
    })
  })

  it('子站的回复盖不掉 status', async () => {
    site.answers = { [SECRETARY]: ok({ ...secretaryTodo, status: 'unavailable' }) }
    expect((await todo()).secretary.status).toBe('ok')
  })

  it('成功时什么都不记，数据库一个字节没变', async () => {
    site.answers = { [SECRETARY]: ok(secretaryTodo), [BLOG]: ok(blogTodo) }
    const before = await tableCounts()
    const output = captureOutput()
    await todo()
    const logged = output.text()
    vi.restoreAllMocks()

    expect(logged).toBe('')
    expect(await tableCounts()).toStrictEqual(before)
  })

  it.each<[string, () => Promise<SiteReply>, object]>([
    ['500', failed(500), { httpStatus: 500 }],
    ['超时', async () => ({ ok: false, errorName: 'TimeoutError' }), { errorName: 'TimeoutError' }],
    [
      '回复不合格',
      ok({ posts: [{ title: '不该出现在日志里的话' }] }),
      { errorName: 'InvalidReply' },
    ],
  ])('子站出错（%s）：只记事件名、站名和原因', async (_name, answer, reason) => {
    site.answers = { [SECRETARY]: ok(secretaryTodo), [BLOG]: answer }
    const output = captureOutput()
    await todo()
    const lines = output.lines()
    vi.restoreAllMocks()

    expect(lines).toHaveLength(1)
    const entry = JSON.parse(lines[0]) as { message: object }
    expect(entry.message).toStrictEqual({ event: 'owner_query_failed', site: 'blog', ...reason })
    for (const secret of ['不该出现', '记账插件名', OWNER, site.asked[0].token, 'Bearer']) {
      expect(lines[0]).not.toContain(secret)
    }
  })

  it('同站的别家页面带着 Cookie 来读：不给跨域头', async () => {
    const res = await testApp.http
      .get(PATH)
      .set('Origin', 'http://localhost:3001')
      .set('Cookie', `cx_refresh=${token}`)
    expect(res.headers['access-control-allow-origin']).toBeUndefined()
    expect(res.headers['access-control-allow-credentials']).toBeUndefined()
  })

  it('别人请求时不向子站发任何东西', async () => {
    await testApp.http.get(PATH).expect(404)
    await testApp.http.get(PATH).set('Cookie', 'cx_refresh=nope').expect(404)
    expect(site.asked).toEqual([])
  })
})
