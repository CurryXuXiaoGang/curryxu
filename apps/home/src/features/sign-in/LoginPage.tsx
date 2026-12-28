import { useMemo } from 'react'
import { useLocation } from 'react-router'
import { FormAlert } from '../../components/form/FormAlert'
import { useViewFocus } from '../../components/useViewFocus'
import { createAuthApi } from '../../lib/auth-api'
import { origins } from '../../lib/config/origins'
import { useI18n } from '../../lib/i18n'
import { navigate } from '../../lib/navigate'
import { parseNext, withNext } from '../../lib/next-url'
import { notifySessionChanged } from '../../lib/session-changed'
import { EntryStatus } from './EntryStatus'
import { LoginForm } from './LoginForm'
import styles from './sign-in.module.css'
import { TermsConfirm } from './TermsConfirm'
import type { Entry } from './entry'
import { useEntry } from './useEntry'

export function LoginPage() {
  const { lang, t } = useI18n()
  const { search } = useLocation()
  const api = useMemo(() => createAuthApi({ lang }), [lang])
  const next = parseNext(search, origins)
  const destination = next ?? '/'
  // 刚重置完密码：别的账号可能还登录着，自动跳走就看不到结果
  const reset = new URLSearchParams(search).get('reset') === '1'
  // 对方站要求两步验证：登录成功也不能直接跳，要看本会话通过没有
  const requireMfa = new URLSearchParams(search).get('mfa') === '1'
  const {
    entry,
    attempt,
    setEntry,
    retry: retryEntry,
    recheck,
  } = useEntry({
    api,
    destination,
    skip: reset,
    requireMfa,
  })
  const [heading, expectChange] = useViewFocus(entry?.kind ?? null)

  function show(next: Entry) {
    expectChange()
    setEntry(next)
  }

  function retry() {
    expectChange()
    retryEntry()
  }

  function checkAgain() {
    expectChange()
    recheck()
  }

  // 页面马上跳走时不用告诉页眉；mfa=1 还留在本页
  function signedIn() {
    if (!requireMfa) return navigate.replace(destination)
    notifySessionChanged()
    checkAgain()
  }

  switch (entry?.kind) {
    case 'form':
      return (
        <div className={styles.page}>
          <h1 ref={heading} tabIndex={-1} className={styles.title}>
            {t.signIn}
          </h1>
          {reset ? (
            <FormAlert tone="success">{t.passwordReset}</FormAlert>
          ) : (
            next && <FormAlert tone="info">{t.signInRequired}</FormAlert>
          )}
          <div className={styles.card}>
            <LoginForm
              key={attempt}
              api={api}
              onSignedIn={signedIn}
              onTermsRequired={() => {
                notifySessionChanged()
                show({ kind: 'terms' })
              }}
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
          onAgreed={requireMfa ? checkAgain : undefined}
          headingRef={heading}
          onSignedOut={() => show({ kind: 'form' })}
        />
      )
    default:
      return <EntryStatus entry={entry} title={t.signIn} headingRef={heading} onRetry={retry} />
  }
}
