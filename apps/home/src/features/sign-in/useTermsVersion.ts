import { useCallback, useEffect, useRef, useState } from 'react'
import type { AuthApi } from '../../lib/auth-api'

/**
 * 页面打开时取一次当前协议版本，用户同意的就是这个版本（design.md D10、D20）。
 * version 为 null 表示还没取到；reload 重新取，失败时保留原来的值。
 */
export function useTermsVersion(api: AuthApi): {
  version: string | null
  reload(): Promise<string | null>
} {
  const [version, setVersion] = useState<string | null>(null)
  const reload = useCallback(async () => {
    const result = await api.legalVersion()
    if (!result.ok) return null
    setVersion(result.value.termsVersion)
    return result.value.termsVersion
  }, [api])

  // 开发模式会把 effect 跑两遍，只取一次
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    void reload()
  }, [reload])

  return { version, reload }
}
