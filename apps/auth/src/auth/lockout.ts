import type { User } from '../entities/user.entity'
import { apiError } from '../http/api-exception.filter'

export const LOCK_MS = 15 * 60 * 1000

export function assertNotLocked({ lockedUntil }: Pick<User, 'lockedUntil'>, now: number): void {
  if (!lockedUntil || lockedUntil.getTime() <= now) return
  const seconds = Math.ceil((lockedUntil.getTime() - now) / 1000)
  throw apiError(429, 'auth.locked', { minutes: Math.ceil(seconds / 60) }, seconds)
}
