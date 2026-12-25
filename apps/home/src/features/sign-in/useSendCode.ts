import { useEffect, useRef, useState } from 'react'
import type { AuthApi } from '../../lib/auth-api'
import { useCooldown } from './useCooldown'

/** 发验证码：挡连点、倒计时，丢掉换了邮箱之后才到的回复 */
export function useSendCode(api: AuthApi, purpose: 'register' | 'reset_password', email: string) {
  const { secondsLeft, start } = useCooldown()
  const [sending, setSending] = useState(false)
  // state 要等重新渲染才生效，挡不住连点
  const busy = useRef(false)
  const address = useRef(email.trim())
  useEffect(() => {
    address.current = email.trim()
  }, [email])

  /** 返回 null：回复到达时邮箱已经换了，页面什么都不用做 */
  async function send() {
    const to = address.current
    busy.current = true
    setSending(true)
    const result = await api.sendCode({ email: to, purpose })
    busy.current = false
    setSending(false)
    if (address.current !== to) return null
    const wait = result.ok ? result.value.resendAfterSeconds : result.retryAfterSeconds
    if (wait !== undefined) start(wait)
    return result
  }

  return { secondsLeft, sending, send, blocked: () => busy.current || secondsLeft > 0 }
}
