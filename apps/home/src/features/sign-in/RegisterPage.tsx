import { useEffect, useMemo } from 'react'
import { useLocation } from 'react-router'
import { useViewFocus } from '../../components/useViewFocus'
import { createAuthApi } from '../../lib/auth-api'
import { origins } from '../../lib/config/origins'
import { useI18n } from '../../lib/i18n'
import { navigate } from '../../lib/navigate'
import { parseNext, withNext } from '../../lib/next-url'
import { EntryStatus } from './EntryStatus'
import { RegisterForm } from './RegisterForm'
import styles from './sign-in.module.css'
import { useEntry } from './useEntry'

export function RegisterPage() {
  const { lang, t } = useI18n()
  const { search } = useLocation()
  const api = useMemo(() => createAuthApi({ lang }), [lang])
  const next = parseNext(search, origins)
  const destination = next ?? '/'
  const loginHref = withNext('/login', next)
  const { entry, attempt, retry: retryEntry } = useEntry({ api, destination })
  const [heading, expectChange] = useViewFocus(entry?.kind ?? null)

  function retry() {
    expectChange()
    retryEntry()
  }

  // 协议确认只在登录页做
  const needsTerms = entry?.kind === 'terms'
  useEffect(() => {
    if (needsTerms) navigate.replace(loginHref)
  }, [needsTerms, loginHref])

  if (entry?.kind !== 'form') {
    return <EntryStatus entry={entry} title={t.register} headingRef={heading} onRetry={retry} />
  }
  return (
    <div className={styles.page}>
      <h1 ref={heading} tabIndex={-1} className={styles.title}>
        {t.register}
      </h1>
      <div className={`${styles.card} ${styles.confirm}`}>
        <RegisterForm key={attempt} api={api} destination={destination} loginHref={loginHref} />
      </div>
      <p className={styles.switch}>
        {t.hasAccount}
        <a href={loginHref} className={styles.entry}>
          {t.goSignIn}
        </a>
      </p>
    </div>
  )
}
