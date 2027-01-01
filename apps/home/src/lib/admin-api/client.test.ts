import { describe, expect, it, vi } from 'vitest'
import { createAdminApi } from './client'

const AT = '2027-01-01T03:04:05Z'
const todo = {
  secretary: { status: 'ok', plugins: [], pluginsTotal: 0, reports: [], reportsTotal: 0 },
  blog: { status: 'not_ready' },
}

function reply(status: number, body: unknown) {
  const fetchImpl = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }),
    ),
  )
  return { fetchImpl, result: createAdminApi({ fetchImpl }).todo() }
}

describe('后台接口客户端', () => {
  it('只问本站，带会话 Cookie，不用缓存', async () => {
    const { fetchImpl, result } = reply(200, todo)
    expect(await result).toEqual({ kind: 'ok', todo })
    expect(fetchImpl).toHaveBeenCalledExactlyOnceWith(
      '/api/auth/admin/todo',
      expect.objectContaining({ credentials: 'same-origin', cache: 'no-store' }),
    )
  })

  it.each<[number, unknown, string]>([
    [404, { statusCode: 404 }, 'not_found'],
    [404, '<html></html>', 'not_found'],
    [403, { statusCode: 403, mfaRequired: true }, 'mfa_required'],
    [403, { statusCode: 403 }, 'unreachable'],
    [401, {}, 'unreachable'],
    [429, {}, 'unreachable'],
    [500, {}, 'unreachable'],
    [503, '<html></html>', 'unreachable'],
    [200, '<html></html>', 'unreachable'],
    [200, {}, 'unreachable'],
    [200, { ...todo, blog: { status: 'ok' } }, 'unreachable'],
    [200, { ...todo, blog: { status: 'later' } }, 'unreachable'],
  ])('%i %j → %s', async (status, body, kind) => {
    expect(await reply(status, body).result).toEqual({ kind })
  })

  it('条目里时间读不懂时不拿去显示', async () => {
    const bad = {
      ...todo,
      secretary: {
        ...todo.secretary,
        plugins: [{ name: 'x', authorName: null, submittedAt: 'soon', isUpdate: false }],
      },
    }
    expect(await reply(200, bad).result).toEqual({ kind: 'unreachable' })
    bad.secretary.plugins[0].submittedAt = AT
    expect((await reply(200, bad).result).kind).toBe('ok')
  })

  it('断网与超时', async () => {
    const offline = createAdminApi({ fetchImpl: () => Promise.reject(new TypeError('offline')) })
    expect(await offline.todo()).toEqual({ kind: 'unreachable' })

    const hanging = createAdminApi({
      timeoutMs: 10,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('timeout')))
        }),
    })
    expect(await hanging.todo()).toEqual({ kind: 'unreachable' })
  })
})

const account = {
  id: '1000002',
  nickname: null,
  email: 'ab***@example.com',
  createdAt: AT,
  lastSeenAt: null,
}
const userList = {
  items: [{ ...account, secretary: { usage: 'off' }, blog: null }],
  page: 1,
  pageSize: 50,
  total: 1,
  secretaryStatus: 'ok',
  blogStatus: 'not_ready',
}
const userDetail = {
  user: account,
  secretary: { status: 'ok', usage: 'none' },
  blog: { status: 'unavailable' },
}
const overview = {
  from: '2026-12-02',
  to: '2026-12-31',
  users: { total: 3, new: 1 },
  secretary: {
    status: 'ok',
    activeYesterday: 1,
    active7d: 2,
    retention7d: { kept: 0, cohort: 0 },
    daily: [{ date: '2026-12-31', users: 1 }],
    actions: [],
    hours: [{ weekday: 1, hour: 0, users: 1 }],
  },
  blog: { status: 'ok', daily: [], since: null, views: 0, topPosts: [] },
}

function serving(status: number, body: unknown) {
  const fetchImpl = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  )
  return { fetchImpl, api: createAdminApi({ fetchImpl }) }
}

describe('统计接口客户端', () => {
  it('概况、名单、一个用户：地址里没有账号编号', async () => {
    const o = serving(200, overview)
    expect(await o.api.overview(7)).toEqual({ kind: 'ok', data: overview })
    expect(o.fetchImpl.mock.calls[0][0]).toBe('/api/auth/admin/overview?days=7')

    const u = serving(200, userList)
    expect(await u.api.users(2)).toEqual({ kind: 'ok', data: userList })
    expect(u.fetchImpl.mock.calls[0][0]).toBe('/api/auth/admin/users?page=2')

    const one = serving(200, userDetail)
    expect(await one.api.user('1000002')).toEqual({ kind: 'ok', data: userDetail })
    expect(one.fetchImpl).toHaveBeenCalledExactlyOnceWith(
      '/api/auth/admin/user',
      expect.objectContaining({
        method: 'POST',
        body: '{"id":"1000002"}',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Accept-Language': 'zh-CN', 'Content-Type': 'application/json' },
      }),
    )
  })

  it.each<[number, unknown, string]>([
    [404, {}, 'not_found'],
    [403, { mfaRequired: true }, 'mfa_required'],
    [500, {}, 'unreachable'],
    [200, {}, 'unreachable'],
  ])('%i → %s', async (status, body, kind) => {
    const { api } = serving(status, body)
    expect(await api.overview(30)).toEqual({ kind })
    expect(await api.users(1)).toEqual({ kind })
    expect(await api.user('1')).toEqual({ kind })
  })

  it.each([
    ['日期不对', { ...overview, from: '2026-13-01' }],
    [
      '星期越界',
      {
        ...overview,
        secretary: { ...overview.secretary, hours: [{ weekday: 0, hour: 1, users: 1 }] },
      },
    ],
    [
      '钟点越界',
      {
        ...overview,
        secretary: { ...overview.secretary, hours: [{ weekday: 1, hour: 24, users: 1 }] },
      },
    ],
    ['块缺字段', { ...overview, blog: { status: 'ok' } }],
  ])('概况读不懂：%s', async (_name, body) => {
    expect(await serving(200, body).api.overview(30)).toEqual({ kind: 'unreachable' })
  })

  it('使用情况只有 on 才要求其余字段', async () => {
    const on = { ...userDetail, secretary: { status: 'ok', usage: 'on' } }
    expect(await serving(200, on).api.user('1')).toEqual({ kind: 'unreachable' })
    const odd = { ...userList, items: [{ ...userList.items[0], secretary: { usage: 'maybe' } }] }
    expect(await serving(200, odd).api.users(1)).toEqual({ kind: 'unreachable' })
  })
})
