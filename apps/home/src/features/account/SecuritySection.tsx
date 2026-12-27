import { useId, type ReactNode } from 'react'
import form from '../../components/form/form.module.css'
import type { User } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { leaveGuard } from './leaveGuard'
import { formatDay } from './profile'
import styles from './account.module.css'

/** 登录和安全。children 是两步验证面板 */
export function SecuritySection({
  user,
  codesUnsaved,
  children,
}: {
  user: User
  codesUnsaved: boolean
  children?: ReactNode
}) {
  const { t } = useI18n()
  const headingId = useId()
  const changedId = useId()
  // undefined：登录服务没给，整行说明不显示；null：从没改过
  const { passwordUpdatedAt } = user
  const changed =
    passwordUpdatedAt === null
      ? t.passwordNeverUpdated
      : passwordUpdatedAt && t.passwordUpdatedOn.replace('{date}', formatDay(passwordUpdatedAt))

  return (
    <section aria-labelledby={headingId} className={styles.card}>
      <h2 id={headingId} className={styles.heading}>
        {t.securityTitle}
      </h2>
      <div className={`${styles.item} ${styles.divided}`}>
        <div className={styles.itemText}>
          <p className={styles.itemTitle}>{t.loginPassword}</p>
          {changed && (
            <p id={changedId} className={styles.explanation}>
              {changed}
            </p>
          )}
        </div>
        <a
          href="/forgot-password"
          className={`${form.secondaryButton} ${styles.itemAction}`}
          aria-describedby={changed ? changedId : undefined}
          {...leaveGuard(codesUnsaved)}
        >
          {t.changePassword}
        </a>
      </div>
      {children}
    </section>
  )
}
