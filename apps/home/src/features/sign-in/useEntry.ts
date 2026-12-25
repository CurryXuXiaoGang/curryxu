import { useCallback, useEffect, useRef, useState } from 'react'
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
  const started = useRef<{ attempt: number; result: Promise<Entry> } | null>(null)

  useEffect(() => {
    if (skip) return
    // 开发模式会把 effect 跑两遍，同一次判断只能续期、跳转一次
    if (started.current?.attempt !== attempt) {
      const guard = createJumpGuard(getSessionStorage())
      started.current = { attempt, result: resolveEntry({ api, destination, guard }) }
    }
    let current = true
    void started.current.result.then((resolved) => {
      if (current) setEntry(resolved)
    })
    return () => {
      current = false
    }
  }, [api, destination, skip, attempt])

  const restart = useCallback(() => {
    setEntry(null)
    setAttempt((n) => n + 1)
  }, [])

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) restart()
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [restart])

  return { entry: entry ?? (skip ? FORM : null), attempt, setEntry, restart }
}
