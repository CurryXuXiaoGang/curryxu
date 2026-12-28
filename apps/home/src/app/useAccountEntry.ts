import { useCallback, useEffect, useRef, useState } from 'react'
import { useBackCacheRestore } from '../components/useBackCacheRestore'
import { createAuthApi, type AuthApi } from '../lib/auth-api'
import { useI18n } from '../lib/i18n'
import { useLoginStarting, useSessionChanged } from '../lib/session-changed'

export type AccountEntry = 'pending' | 'signed-in' | 'signed-out'

export function useAccountEntry(): AccountEntry {
  const [entry, setEntry] = useState<AccountEntry>('pending')
  const [attempt, setAttempt] = useState(0)
  const { beginSessionQuery } = useI18n()
  const started = useRef<{
    attempt: number
    session: ReturnType<AuthApi['session']>
    applyLang: ReturnType<typeof beginSessionQuery>
    stale: boolean
  } | null>(null)

  const discard = useCallback(() => {
    if (started.current) started.current.stale = true
  }, [])
  const requery = useCallback(() => {
    // 重查要到下次渲染才发出，这之前到的旧答复也不能用
    discard()
    setAttempt((n) => n + 1)
  }, [discard])
  // 恢复时不退回 pending：清空文字会让带焦点的链接丢焦点
  useBackCacheRestore(requery)
  useSessionChanged(requery)
  // 只作废不重查：登录失败时不多发请求
  useLoginStarting(discard)

  useEffect(() => {
    // 按 attempt 缓存：StrictMode 重跑 effect 不重复查询
    if (started.current?.attempt !== attempt) {
      // lang 固定：页眉不显示认证服务的提示文字，切换语言不用重查
      started.current = {
        attempt,
        session: createAuthApi({ lang: 'zh' }).session(),
        applyLang: beginSessionQuery(),
        stale: false,
      }
    }
    const query = started.current
    let current = true
    const fallback = setTimeout(() => setEntry('signed-out'), 1000)
    void query.session.then((result) => {
      // 作废的答复不清兜底：没有重查时（登录失败）到点仍显示「登录」
      if (!current || query.stale) return
      clearTimeout(fallback)
      query.applyLang(result)
      setEntry(result.ok && result.value.status !== 'anonymous' ? 'signed-in' : 'signed-out')
    })
    return () => {
      current = false
      clearTimeout(fallback)
    }
  }, [attempt, beginSessionQuery])

  return entry
}
