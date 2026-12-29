import type { AuthApi } from '../../lib/auth-api'
import { navigate } from '../../lib/navigate'
import { notifySessionChanged } from '../../lib/session-changed'
import type { createJumpGuard } from './jumpGuard'

export type Entry =
  | { kind: 'form' }
  | { kind: 'terms' }
  | { kind: 'mfa-setup' }
  | { kind: 'jumped' }
  | { kind: 'signed-in'; href: string }
  | { kind: 'unavailable' }

/** 打开登录页、注册页时该显示什么；已登录就续期并跳走（design.md「登录跳转的完整流程」） */
export async function resolveEntry({
  api,
  destination,
  guard,
  requireMfa = false,
  afterSignIn = false,
  onSignedIn,
}: {
  api: AuthApi
  destination: string
  guard: ReturnType<typeof createJumpGuard>
  /** 地址带 mfa=1：本会话通过了两步验证才跳走（约定 §8） */
  requireMfa?: boolean
  /** 用户刚在本页登录或确认了协议 */
  afterSignIn?: boolean
  /** 查到已登录时调用，下面可能直接跳走 */
  onSignedIn?(): void
}): Promise<Entry> {
  const session = await api.session()
  // 刚登录完却查不到状态：给出重试，不能不声不响地退回空表单
  if (!session.ok) return { kind: afterSignIn ? 'unavailable' : 'form' }
  if (session.value.status === 'anonymous') return { kind: 'form' }
  onSignedIn?.()
  if (session.value.status === 'terms_required') return { kind: 'terms' }
  if (requireMfa && !session.value.mfa) {
    return { kind: session.value.totpEnabled ? 'form' : 'mfa-setup' }
  }

  const refreshed = await api.refresh()
  if (refreshed.ok) {
    // 用户自己刚操作过，不是两个站在来回跳
    if (!afterSignIn && !guard.allow(destination)) return { kind: 'signed-in', href: destination }
    navigate.replace(destination)
    return { kind: 'jumped' }
  }
  if (refreshed.status !== 401) return { kind: 'unavailable' }

  // 续期被拒绝：会话可能刚失效，再查一次，但不再续期
  const again = await api.session()
  if (!again.ok) return { kind: afterSignIn ? 'unavailable' : 'form' }
  if (again.value.status === 'anonymous') {
    // 页眉打开时查到的可能还是已登录
    notifySessionChanged()
    return { kind: 'form' }
  }
  return { kind: again.value.status === 'terms_required' ? 'terms' : 'unavailable' }
}
