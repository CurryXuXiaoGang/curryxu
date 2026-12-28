import type { MouseEvent } from 'react'

/**
 * 会离开账号页的链接在恢复码没确认保存时停用：保留 href，取消点击。
 * 点按和回车都走 onClick。
 */
export const leaveGuard = (disabled: boolean) => ({
  'aria-disabled': disabled || undefined,
  onClick: (event: MouseEvent) => {
    if (disabled) event.preventDefault()
  },
})
