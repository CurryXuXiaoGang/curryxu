import { useCallback, useEffect, useRef, useState } from 'react'
import { useBackCacheRestore } from './useBackCacheRestore'

/**
 * 按钮展开一块面板。Esc 收起并把焦点还给按钮；点别处、焦点移到别处也收起，
 * 免得面板挡住后面聚焦的控件（WCAG 2.4.11）
 */
export function useDisclosure() {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLElement>(null)

  // 从后退缓存回来时不留着离开时展开的面板
  useBackCacheRestore(useCallback(() => setOpen(false), []))

  useEffect(() => {
    if (!open) return
    const closeIfOutside = ({ target }: Event) => {
      const inside = [buttonRef, panelRef].some((ref) => ref.current?.contains(target as Node))
      if (!inside) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('keydown', closeOnEscape)
    document.addEventListener('pointerdown', closeIfOutside)
    document.addEventListener('focusin', closeIfOutside)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('pointerdown', closeIfOutside)
      document.removeEventListener('focusin', closeIfOutside)
    }
  }, [open])

  return {
    open,
    toggle: () => setOpen((value) => !value),
    close: () => setOpen(false),
    buttonRef,
    panelRef,
  }
}
