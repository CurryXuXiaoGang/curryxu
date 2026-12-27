import { AccountDeletedNotice } from './AccountDeletedNotice'
import styles from './HomePage.module.css'

export function HomePage() {
  return (
    <div className={`container ${styles.page}`}>
      <h1>curryxu</h1>
      <AccountDeletedNotice />
    </div>
  )
}
