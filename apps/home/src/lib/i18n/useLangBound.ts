import { useCallback, useState } from 'react'
import { useI18n, type Lang } from '.'

type Next<T> = T | null | ((prev: T | null) => T | null)

/**
 * 按语言绑定的 state：存着的是某种语言的文字（提示、字段错误）。
 * 语言一换就清空；切换前拿到的 setter（多半在等请求回复）写什么都不算数。
 */
export function useLangBound<T>(): [T | null, (next: Next<T>) => void] {
  const { lang } = useI18n()
  // epoch 每换一次语言加一：切过去又切回来，旧 setter 也对不上
  const [state, setState] = useState<{ lang: Lang; epoch: number; value: T | null }>({
    lang,
    epoch: 0,
    value: null,
  })
  // 渲染时直接改：不让旧语言的文字上屏哪怕一帧
  if (state.lang !== lang) setState({ lang, epoch: state.epoch + 1, value: null })

  const { epoch } = state
  const set = useCallback(
    (next: Next<T>) => {
      setState((current) => {
        if (current.epoch !== epoch) return current
        const value =
          typeof next === 'function' ? (next as (prev: T | null) => T | null)(current.value) : next
        return Object.is(value, current.value) ? current : { ...current, value }
      })
    },
    [epoch],
  )

  return [state.lang === lang ? state.value : null, set]
}
