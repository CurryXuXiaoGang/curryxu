import { useCallback, useEffect, useRef } from 'react'

/**
 * 用户操作换了画面后，原来的按钮没了，焦点会掉回页面开头：把它移到新画面的标题（tabIndex=-1）。
 * view 是当前画面的名字，null 表示还在等结果。用户操作时调用 expectChange；第一次打开不移动焦点。
 */
export function useViewFocus(view: string | null) {
  const heading = useRef<HTMLHeadingElement>(null)
  const expected = useRef(false)
  const expectChange = useCallback(() => {
    expected.current = true
  }, [])

  useEffect(() => {
    if (!expected.current) return
    if (view !== null) expected.current = false
    // 等待时用户可能已经移到页眉的链接上，不抢走
    if (document.activeElement === document.body) heading.current?.focus()
  }, [view])

  return [heading, expectChange] as const
}
