import { useId, type ReactNode } from 'react'
import type { User } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { leaveGuard } from './leaveGuard'
import { formatDay } from './profile'
import styles from './account.module.css'

/** 协议和数据。children 是注销账号 */
export function AgreementSection({
  user,
  status,
  codesUnsaved,
  children,
}: {
  user: User
  status: 'active' | 'terms_required'
  codesUnsaved: boolean
  children: ReactNode
}) {
  const { t } = useI18n()
  const headingId = useId()
  const { termsVersion, termsAgreedAt } = user

  // termsVersion 为 undefined：登录服务没给，只放两个链接
  let state: string | null = null
  if (termsVersion !== undefined) {
    if (status === 'terms_required') {
      state = termsVersion
        ? t.termsNotAgreedSince.replace('{version}', termsVersion)
        : t.termsNotAgreed
    } else if (termsVersion) {
      state = (termsAgreedAt ? t.agreedTermsOn : t.agreedTerms)
        .replace('{version}', termsVersion)
        .replace('{date}', termsAgreedAt ? formatDay(termsAgreedAt) : '')
    }
  }

  const documents = [
    { href: '/legal/terms', title: t.termsTitle },
    { href: '/legal/privacy', title: t.privacyTitle },
  ]

  return (
    <section aria-labelledby={headingId} className={styles.card}>
      <h2 id={headingId} className={styles.heading}>
        {t.agreementsTitle}
      </h2>
      <div>
        <p className={styles.itemTitle}>{t.agreementsRowTitle}</p>
        {state && <p className={styles.explanation}>{state}</p>}
        {/* 不用列表：页面上的列表只有恢复码 */}
        <div className={styles.documents}>
          {documents.map(({ href, title }) => (
            <a key={href} href={href} className={styles.document} {...leaveGuard(codesUnsaved)}>
              {title}
            </a>
          ))}
        </div>
      </div>
      {children}
    </section>
  )
}
