import { useCallback, useEffect, useRef, useState } from 'react'
import type { Result } from '../../lib/admin-api/client'

/** 只认最后一次请求的回复；换参数时先留着旧结果，新的到了再换 */
export function useAdminQuery<T>(
  query: () => Promise<Result<T>>,
  initial: Result<T> | null = null,
) {
  const [result, setResult] = useState(initial)
  const latest = useRef(0)

  const load = useCallback(() => {
    const ticket = ++latest.current
    void query().then((next) => {
      if (ticket === latest.current) setResult(next)
    })
  }, [query])

  useEffect(() => {
    load()
    // 离开这一页以后才到的回复不再算数
    return () => {
      // 这里的 ref 是计数器不是节点，要的就是卸载那一刻的值
      // eslint-disable-next-line react-hooks/exhaustive-deps
      latest.current++
    }
  }, [load])

  return [result, load] as const
}
