import { useEffect, useRef, useState } from 'react'
import { createAuthApi, type AuthApi } from '../lib/auth-api'

export type AccountEntry = 'pending' | 'signed-in' | 'signed-out'

export function useAccountEntry(): AccountEntry {
  const [entry, setEntry] = useState<AccountEntry>('pending')
  const started = useRef<ReturnType<AuthApi['session']> | null>(null)

  useEffect(() => {
    // lang 固定：页眉不显示认证服务的提示文字，切换语言不用重查
    started.current ??= createAuthApi({ lang: 'zh' }).session()
    let current = true
    void started.current.then((result) => {
      if (!current) return
      setEntry(result.ok && result.value.status !== 'anonymous' ? 'signed-in' : 'signed-out')
    })
    return () => {
      current = false
    }
  }, [])

  return entry
}
