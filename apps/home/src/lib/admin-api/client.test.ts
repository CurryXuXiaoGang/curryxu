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
