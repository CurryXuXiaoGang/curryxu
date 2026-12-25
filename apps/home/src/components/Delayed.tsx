import { useEffect, useState, type ReactNode } from 'react'

/** 设计基线 §6：请求超过 1 秒才显示加载状态 */
export function Delayed({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), 1000)
    return () => clearTimeout(timer)
  }, [])
  return shown ? children : null
}
