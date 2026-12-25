import type { ReactNode } from 'react'
import styles from './form.module.css'

const ICONS = { danger: '!', success: '✓', info: 'i' }

/** 失败用 danger，会立即打断读屏；其余两种等读屏空闲再念 */
export function FormAlert({
  id,
  tone,
  children,
}: {
  id?: string
  tone: keyof typeof ICONS
  children: ReactNode
}) {
  return (
    <div
      id={id}
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`${styles.alert} ${styles[tone]}`}
    >
      <span className={styles.alertIcon} aria-hidden="true">
        {ICONS[tone]}
      </span>
      <span className={styles.alertText}>{children}</span>
    </div>
  )
}
