import type { AuthApi } from '../../lib/auth-api'
import { navigate } from '../../lib/navigate'
import type { createJumpGuard } from './jumpGuard'

export type Entry =
  | { kind: 'form' }
  | { kind: 'terms' }
  | { kind: 'jumped' }
  | { kind: 'signed-in'; href: string }
  | { kind: 'unavailable' }

/** 打开登录页、注册页时该显示什么；已登录就续期并跳走（design.md「登录跳转的完整流程」） */
export async function resolveEntry({
  api,
  destination,
  guard,
}: {
  api: AuthApi
  destination: string
  guard: ReturnType<typeof createJumpGuard>
}): Promise<Entry> {
  const session = await api.session()
  if (!session.ok || session.value.status === 'anonymous') return { kind: 'form' }
  if (session.value.status === 'terms_required') return { kind: 'terms' }

  const refreshed = await api.refresh()
  if (refreshed.ok) {
    if (!guard.allow(destination)) return { kind: 'signed-in', href: destination }
    navigate.replace(destination)
    return { kind: 'jumped' }
  }
  if (refreshed.status !== 401) return { kind: 'unavailable' }

  // 续期被拒绝：会话可能刚失效，再查一次，但不再续期
  const again = await api.session()
  if (!again.ok || again.value.status === 'anonymous') return { kind: 'form' }
  return { kind: again.value.status === 'terms_required' ? 'terms' : 'unavailable' }
}
