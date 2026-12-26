import { useMemo } from 'react'
import { useLocation } from 'react-router'
import { createAuthApi } from '../../lib/auth-api'
import { origins } from '../../lib/config/origins'
import { useI18n } from '../../lib/i18n'
import { parseNext, withNext } from '../../lib/next-url'
import { ResetPasswordForm } from './ResetPasswordForm'
import styles from './sign-in.module.css'

// 不查登录状态：已登录的人也要能改密码
export function ForgotPasswordPage() {
  const { lang, t } = useI18n()
  const { search } = useLocation()
  const api = useMemo(() => createAuthApi({ lang }), [lang])
  const next = parseNext(search, origins)

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t.resetPassword}</h1>
      <div className={`${styles.card} ${styles.confirm}`}>
        <ResetPasswordForm api={api} destination={withNext('/login?reset=1', next)} />
      </div>
      <p className={styles.switch}>
        <a href={withNext('/login', next)} className={styles.entry}>
          {t.backToSignIn}
        </a>
      </p>
    </div>
  )
}
