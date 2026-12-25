import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthApi, Failure, Result, Session } from '../../lib/auth-api'
import { navigate } from '../../lib/navigate'
import { resolveEntry } from './entry'

const DESTINATION = 'https://mysecretary.curryxu.com/'
const user = { id: '10001', email: 'alice@example.com', nickname: '小艾' }
const active: Result<Session> = { ok: true, value: { status: 'active', user } }
const terms: Result<Session> = { ok: true, value: { status: 'terms_required', user } }
const anonymous: Result<Session> = { ok: true, value: { status: 'anonymous' } }
const failed = (status: number | null): Failure => ({ ok: false, status, message: null })

let replace: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  replace = vi.spyOn(navigate, 'replace').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

async function resolve(o: {
  sessions: Result<Session>[]
  refresh?: Result<true>
  allow?: boolean
}) {
  const session = vi.fn<AuthApi['session']>()
  for (const reply of o.sessions) session.mockResolvedValueOnce(reply)
  const refresh = vi
    .fn<AuthApi['refresh']>()
    .mockResolvedValue(o.refresh ?? { ok: true, value: true })
  const allow = vi.fn(() => o.allow ?? true)
  const entry = await resolveEntry({
    api: { session, refresh } as unknown as AuthApi,
    destination: DESTINATION,
    guard: { allow },
  })
  return { entry, session, refresh, allow }
}

describe('已登录时不再要求输密码 / 打开页面时的判断', () => {
  it('已登录：续期一次后跳一次', async () => {
    const { entry, refresh } = await resolve({ sessions: [active] })
    expect(entry).toEqual({ kind: 'jumped' })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(replace.mock.calls).toEqual([[DESTINATION]])
  })

  it.each([
    ['未登录', anonymous, 'form'],
    ['状态查询失败', failed(500), 'form'],
    ['连不上', failed(null), 'form'],
    ['需要重新确认协议', terms, 'terms'],
  ])('%s：不续期、不跳', async (_, session, kind) => {
    const { entry, refresh } = await resolve({ sessions: [session] })
    expect(entry).toEqual({ kind })
    expect(refresh).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()
  })
})

describe('登录不来回跳 / 续期之后', () => {
  it.each([
    ['未登录', anonymous, 'form'],
    ['需要重新确认协议', terms, 'terms'],
    ['仍是已登录', active, 'unavailable'],
    ['查询失败', failed(500), 'form'],
  ])('续期被拒绝，再查一次是「%s」：不再续期、不跳', async (_, second, kind) => {
    const { entry, session, refresh } = await resolve({
      sessions: [active, second],
      refresh: failed(401),
    })
    expect(entry).toEqual({ kind })
    expect(session).toHaveBeenCalledTimes(2)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()
  })

  it.each([500, 429, null])('续期失败（%s）：显示服务不可用，不跳、不再查', async (status) => {
    const { entry, session, allow } = await resolve({ sessions: [active], refresh: failed(status) })
    expect(entry).toEqual({ kind: 'unavailable' })
    expect(session).toHaveBeenCalledTimes(1)
    expect(allow).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()
  })

  it('刚自动跳过同一去向：续期后停下，给出去向', async () => {
    const { entry, refresh } = await resolve({ sessions: [active], allow: false })
    expect(entry).toEqual({ kind: 'signed-in', href: DESTINATION })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()
  })
})
