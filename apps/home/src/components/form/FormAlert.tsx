import type { ReactNode } from 'react'
import styles from './form.module.css'

const ICONS = { danger: '!', success: '✓', info: 'i' }

/** 失败用 danger，会立即打断读屏；其余两种等读屏空闲再念。放在 LiveStatus 里时 live 传 false，免得念两遍 */
export function FormAlert({
  id,
  tone,
  live = tone === 'danger' ? 'alert' : 'status',
  children,
}: {
  id?: string
  tone: keyof typeof ICONS
  live?: 'alert' | 'status' | false
  children: ReactNode
}) {
  return (
    <div id={id} role={live || undefined} className={`${styles.alert} ${styles[tone]}`}>
      <span className={styles.alertIcon} aria-hidden="true">
        {ICONS[tone]}
      </span>
      <span className={styles.alertText}>{children}</span>
    </div>
  )
}
