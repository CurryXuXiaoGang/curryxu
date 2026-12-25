import type { ReactNode } from 'react'
import styles from './Shell.module.css'

export function Shell({
  children,
  skipLabel = '跳到正文',
}: {
  children: ReactNode
  skipLabel?: string
}) {
  return (
    <>
      <a href="#main" className="skip-link">
        {skipLabel}
      </a>
      <header className={styles.header}>
        <div className={styles.inner}>
          <a href="/" className={styles.siteName}>
            curryxu
          </a>
        </div>
      </header>
      <main id="main">{children}</main>
    </>
  )
}
