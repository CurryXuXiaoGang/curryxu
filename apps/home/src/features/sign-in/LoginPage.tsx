import { useMemo } from 'react'
import { useLocation } from 'react-router'
import { Delayed } from '../../components/Delayed'
import { FormAlert } from '../../components/form/FormAlert'
import form from '../../components/form/form.module.css'
import { createAuthApi } from '../../lib/auth-api'
import { origins } from '../../lib/config/origins'
import { useI18n } from '../../lib/i18n'
import { parseNext, withNext } from '../../lib/next-url'
import { LoginForm } from './LoginForm'
import styles from './sign-in.module.css'
import { TermsConfirm } from './TermsConfirm'
import { useEntry } from './useEntry'

export function LoginPage() {
  const { lang, t } = useI18n()
  const { search } = useLocation()
  const api = useMemo(() => createAuthApi({ lang }), [lang])
  const next = parseNext(search, origins)
  const destination = next ?? '/'
  // 刚重置完密码：别的账号可能还登录着，自动跳走就看不到结果
  const reset = new URLSearchParams(search).get('reset') === '1'
  const { entry, attempt, setEntry, restart } = useEntry({ api, destination, skip: reset })

  switch (entry?.kind) {
    case 'form':
      return (
        <div className={styles.page}>
          <h1 className={styles.title}>{t.signIn}</h1>
          {reset ? (
            <FormAlert tone="success">{t.passwordReset}</FormAlert>
          ) : (
            next && <FormAlert tone="info">{t.signInRequired}</FormAlert>
          )}
          <div className={styles.card}>
            <LoginForm
              key={attempt}
              api={api}
              destination={destination}
              onTermsRequired={() => setEntry({ kind: 'terms' })}
            />
            <a href={withNext('/forgot-password', next)} className={styles.entry}>
              {t.forgotPassword}
            </a>
          </div>
          <p className={styles.switch}>
            {t.noAccount}
            <a href={withNext('/register', next)} className={styles.entry}>
              {t.goRegister}
            </a>
          </p>
        </div>
      )
    case 'terms':
      return (
        <TermsConfirm
          api={api}
          destination={destination}
          onSignedOut={() => setEntry({ kind: 'form' })}
        />
      )
    case 'signed-in':
      return (
        <div className={styles.page}>
          <h1 className={styles.title}>{t.signedIn}</h1>
          <a href={entry.href} className={form.primaryButton}>
            {t.continueOn}
          </a>
        </div>
      )
    case 'unavailable':
      return (
        <div className={styles.page}>
          <h1 className={styles.title}>{t.signIn}</h1>
          <FormAlert tone="danger">{t.serviceUnavailable}</FormAlert>
          <button type="button" className={form.secondaryButton} onClick={restart}>
            {t.retry}
          </button>
        </div>
      )
    default:
      // 还在查，或者正在跳走
      return (
        <div className={styles.page}>
          <h1 className={styles.title}>{t.signIn}</h1>
          <Delayed>
            <p role="status" className={styles.checking}>
              {t.checkingSignIn}
            </p>
          </Delayed>
        </div>
      )
  }
}
