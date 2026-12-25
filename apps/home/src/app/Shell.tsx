import type { ReactNode } from 'react'
import styles from './Shell.module.css'

export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className="skip-link">
        跳到正文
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
