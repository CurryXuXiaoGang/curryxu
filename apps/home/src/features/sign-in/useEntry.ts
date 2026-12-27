import { useCallback, useEffect, useRef, useState } from 'react'
import { useBackCacheRestore } from '../../components/useBackCacheRestore'
import type { AuthApi } from '../../lib/auth-api'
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
}: {
  api: AuthApi
  destination: string
  /** 不查登录状态，直接显示表单 */
  skip?: boolean
}) {
  const [attempt, setAttempt] = useState(0)
  const [entry, setEntry] = useState<Entry | null>(null)
  const started = useRef<{ attempt: number; result: Promise<Entry>; applied: boolean } | null>(null)

  useEffect(() => {
    if (skip) return
    // 开发模式会把 effect 跑两遍，同一次判断只能续期、跳转一次
    if (started.current?.attempt !== attempt) {
      const guard = createJumpGuard(getSessionStorage())
      const result = resolveEntry({ api, destination, guard })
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
  }, [api, destination, skip, attempt])

  const restart = useCallback(() => {
    setEntry(null)
    setAttempt((n) => n + 1)
  }, [])

  useBackCacheRestore(restart)

  return { entry: entry ?? (skip ? FORM : null), attempt, setEntry, restart }
}
