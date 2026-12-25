import { origins } from '../../lib/config/origins'
import styles from './HomePage.module.css'

const ENTRIES = [
  { label: '博客', href: origins.blog },
  { label: '我的秘书', href: origins.secretary },
  { label: '账号', href: '/account' },
]

export function HomePage() {
  return (
    <div className={styles.page}>
      <h1>curryxu</h1>
      <nav aria-label="入口">
        <ul className={styles.list}>
          {ENTRIES.map(({ label, href }) => (
            <li key={label}>
              <a href={href} className={styles.entry}>
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
