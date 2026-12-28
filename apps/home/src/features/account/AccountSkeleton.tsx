import { useI18n } from '../../lib/i18n'
import styles from './account.module.css'

/** 读账号资料超过 1 秒时的占位：和真页面同样的分栏，不含任何账号内容 */
export function AccountSkeleton() {
  const { t } = useI18n()
  return (
    <>
      <p role="status" className={styles.srOnly}>
        {t.checkingSignIn}
      </p>
      <div className={styles.columns} data-skeleton aria-hidden="true">
        <div className={`${styles.card} ${styles.profile}`}>
          <span className={`${styles.avatar} ${styles.block}`} />
          <span className={`${styles.line} ${styles.block}`} />
          <span className={`${styles.line} ${styles.block}`} />
        </div>
        <div className={styles.main}>
          <div className={styles.tiles}>
            <span className={`${styles.tilePlaceholder} ${styles.block}`} />
            <span className={`${styles.tilePlaceholder} ${styles.block}`} />
          </div>
          <div className={styles.card}>
            <span className={`${styles.line} ${styles.block}`} />
            <span className={`${styles.line} ${styles.block}`} />
          </div>
        </div>
      </div>
    </>
  )
}
