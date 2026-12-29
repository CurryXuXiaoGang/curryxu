import { useCallback, useEffect, useRef, useState } from 'react'
import { useBackCacheRestore } from '../../components/useBackCacheRestore'
import type { AuthApi } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { resolveEntry, type Entry } from './entry'
import { createJumpGuard, getSessionStorage } from './jumpGuard'

const FORM: Entry = { kind: 'form' }

/**
 * 打开页面时判断一次登录状态，从后退缓存回来时重新判断。
 * entry 为 null 表示还在查；attempt 用作表单的 key，重新判断后表单从头开始。
 */
export function useEntry({
  api,
  destination,
  skip = false,
  requireMfa = false,
}: {
  api: AuthApi
  destination: string
  /** 不查登录状态，直接显示表单 */
  skip?: boolean
  requireMfa?: boolean
}) {
  const { tieVisit } = useI18n()
  const [{ attempt, afterSignIn }, setRun] = useState({ attempt: 0, afterSignIn: false })
  const [entry, setEntry] = useState<Entry | null>(null)
  const started = useRef<{ attempt: number; result: Promise<Entry>; applied: boolean } | null>(null)

  // 刚登录完要重新判断时，skip 不再适用
  const skipped = skip && !afterSignIn

  useEffect(() => {
    if (skipped) return
    // 开发模式会把 effect 跑两遍，同一次判断只能续期、跳转一次
    if (started.current?.attempt !== attempt) {
      const guard = createJumpGuard(getSessionStorage())
      const result = resolveEntry({
        api,
        destination,
        guard,
        requireMfa,
        afterSignIn,
        onSignedIn: tieVisit,
      })
      started.current = { attempt, result, applied: false }
    }
    const check = started.current
    let current = true
    void check.result.then((resolved) => {
      // 结果只用一次：切换语言会换 api、重跑这里，不能把确认协议等后来的步骤盖掉
      if (!current || check.applied) return
      check.applied = true
      setEntry(resolved)
    })
    return () => {
      current = false
    }
  }, [api, destination, skipped, requireMfa, afterSignIn, attempt, tieVisit])

  const run = useCallback((afterSignIn: boolean) => {
    setEntry(null)
    setRun(({ attempt }) => ({ attempt: attempt + 1, afterSignIn }))
  }, [])
  /** 从后退缓存回来：当作重新打开 */
  const restart = useCallback(() => run(false), [run])
  /** 点「重试」：是不是刚登录过照旧 */
  const retry = useCallback(() => {
    setEntry(null)
    setRun((last) => ({ ...last, attempt: last.attempt + 1 }))
  }, [])
  /** 在本页登录或确认协议之后，重新判断一次 */
  const recheck = useCallback(() => run(true), [run])

  useBackCacheRestore(restart)

  return { entry: entry ?? (skipped ? FORM : null), attempt, setEntry, retry, recheck }
}
