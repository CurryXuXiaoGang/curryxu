import { useEffect, type RefObject } from 'react'

/** seq 每变一次就把元素滚到可见处；0 表示还没有内容。同样的提示再次出现也要让 seq 加一 */
export function useRevealOnChange(ref: RefObject<HTMLElement | null>, seq: number): void {
  useEffect(() => {
    if (seq === 0) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ref.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' })
  }, [ref, seq])
}
