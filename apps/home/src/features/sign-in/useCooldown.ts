import { useCallback, useEffect, useState } from 'react'

const MAX_SECONDS = 60

/** 重发验证码的倒计时；只接受 1–60 秒，更久的等待由页面显示提示 */
export function useCooldown(): { secondsLeft: number; start(seconds: number): void } {
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(0)

  const start = useCallback((seconds: number) => {
    if (!(seconds >= 1 && seconds <= MAX_SECONDS)) return
    setEndsAt(Date.now() + seconds * 1000)
    setSecondsLeft(Math.ceil(seconds))
  }, [])

  useEffect(() => {
    if (endsAt === null) return
    // 按结束时间算，不逐次减一：去邮件应用看验证码时，手机会停掉计时器
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
      setSecondsLeft(left)
      if (left === 0) setEndsAt(null)
    }, 1000)
    return () => clearInterval(timer)
  }, [endsAt])

  return { secondsLeft, start }
}
