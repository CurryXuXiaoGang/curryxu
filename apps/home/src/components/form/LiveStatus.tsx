import type { ReactNode } from 'react'
import styles from './form.module.css'

/** 一直留在页面上的读屏区域：和文字一起插入的 role="status" 常常不会被念出来 */
export function LiveStatus({ children }: { children: ReactNode }) {
  return (
    <div role="status" className={styles.liveStatus}>
      {children}
    </div>
  )
}
