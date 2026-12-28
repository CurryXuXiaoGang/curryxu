import { useCallback, useEffect, useRef, useState } from 'react'
import { useBackCacheRestore } from '../components/useBackCacheRestore'
import { createAuthApi, type AuthApi } from '../lib/auth-api'

export type AccountEntry = 'pending' | 'signed-in' | 'signed-out'

export function useAccountEntry(): AccountEntry {
  const [entry, setEntry] = useState<AccountEntry>('pending')
  const [attempt, setAttempt] = useState(0)
  const started = useRef<{ attempt: number; session: ReturnType<AuthApi['session']> } | null>(null)

  // 恢复时不退回 pending：清空文字会让带焦点的链接丢焦点
  useBackCacheRestore(useCallback(() => setAttempt((n) => n + 1), []))

  useEffect(() => {
    // 按 attempt 缓存：StrictMode 重跑 effect 不重复查询
    if (started.current?.attempt !== attempt) {
      // lang 固定：页眉不显示认证服务的提示文字，切换语言不用重查
      started.current = { attempt, session: createAuthApi({ lang: 'zh' }).session() }
    }
    let current = true
    const fallback = setTimeout(() => setEntry('signed-out'), 1000)
    void started.current.session.then((result) => {
      if (!current) return
      clearTimeout(fallback)
      setEntry(result.ok && result.value.status !== 'anonymous' ? 'signed-in' : 'signed-out')
    })
    return () => {
      current = false
      clearTimeout(fallback)
    }
  }, [attempt])

  return entry
}
