import { origins } from '../../lib/config/origins'
import { useI18n } from '../../lib/i18n'
import { AccountDeletedNotice } from './AccountDeletedNotice'
import styles from './HomePage.module.css'

const ENTRIES = [
  { label: 'blog', href: origins.blog },
  { label: 'secretary', href: origins.secretary },
  { label: 'account', href: '/account' },
] as const

export function HomePage() {
  const { t } = useI18n()
  return (
    <div className={styles.page}>
      <h1>curryxu</h1>
      <AccountDeletedNotice />
      <nav aria-label={t.homeEntries}>
        <ul className={styles.list}>
          {ENTRIES.map(({ label, href }) => (
            <li key={label}>
              <a href={href} className={styles.entry}>
                {t[label]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
