import { useI18n } from '../lib/i18n'
import styles from './Footer.module.css'

export function Footer() {
  const { t } = useI18n()
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.inner}`}>
        <span className={styles.copyright}>© {new Date().getFullYear()} curryxu</span>
        <a href="/legal/terms" className={styles.footerLink}>
          {t.termsTitle}
        </a>
        <a href="/legal/privacy" className={styles.footerLink}>
          {t.privacyTitle}
        </a>
        <a href="#top" className={styles.footerLink}>
          {t.backToTop}
        </a>
      </div>
    </footer>
  )
}
