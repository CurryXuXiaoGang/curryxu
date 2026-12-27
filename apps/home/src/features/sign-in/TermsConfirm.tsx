import { useRef, useState, type RefObject } from 'react'
import { FormAlert } from '../../components/form/FormAlert'
import form from '../../components/form/form.module.css'
import { useRevealOnChange } from '../../components/useRevealOnChange'
import type { AuthApi } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { useLangBound } from '../../lib/i18n/useLangBound'
import { navigate } from '../../lib/navigate'
import styles from './sign-in.module.css'
import { useTermsVersion } from './useTermsVersion'

type Failure = { tone: 'danger' | 'info'; text: string }

export function TermsConfirm({
  api,
  destination,
  headingRef,
  onSignedOut,
}: {
  api: AuthApi
  destination: string
  headingRef: RefObject<HTMLHeadingElement | null>
  /** 退出成功，或会话已经失效：回到登录表单 */
  onSignedOut(): void
}) {
  const { t } = useI18n()
  const { version, reload } = useTermsVersion(api)
  const [pending, setPending] = useState<'agree' | 'signOut' | null>(null)
  const [agreeFailure, setAgreeFailure] = useLangBound<Failure>()
  const [signOutFailed, setSignOutFailed] = useState(false)
  // 同样的提示再次出现也要再滚动一次
  const [agreeFailures, setAgreeFailures] = useState(0)
  const [signOutFailures, setSignOutFailures] = useState(0)
  // state 要等重新渲染才生效，挡不住连点；两个按钮共用
  const busy = useRef(false)
  const agreeActions = useRef<HTMLDivElement>(null)
  const signOutActions = useRef<HTMLDivElement>(null)
  useRevealOnChange(agreeActions, agreeFailures)
  useRevealOnChange(signOutActions, signOutFailures)

  function start(action: 'agree' | 'signOut') {
    if (busy.current) return false
    busy.current = true
    setPending(action)
    setAgreeFailure(null)
    setSignOutFailed(false)
    return true
  }

  function stop() {
    busy.current = false
    setPending(null)
  }

  function failAgree(text: string | null, tone: Failure['tone'] = 'danger') {
    stop()
    setAgreeFailure({ tone, text: text ?? t.serviceUnavailable })
    setAgreeFailures((n) => n + 1)
  }

  async function agree() {
    if (!start('agree')) return
    if (version === null) {
      void reload()
      return failAgree(null)
    }
    const agreed = await api.agreeTerms(version)
    if (!agreed.ok) {
      // 会话已失效，再试也不会成功
      if (agreed.status === 401) return onSignedOut()
      // 400 可能是版本又更新了：重新取一次，变了就请用户重新阅读
      const latest = agreed.status === 400 ? await reload() : null
      if (latest !== null && latest !== version) return failAgree(t.termsChanged, 'info')
      return failAgree(agreed.message)
    }
    const refreshed = await api.refresh()
    if (!refreshed.ok) {
      return refreshed.status === 401 ? onSignedOut() : failAgree(refreshed.message)
    }
    // 按钮保持进行中：页面马上离开
    navigate.replace(destination)
  }

  async function signOut() {
    if (!start('signOut')) return
    const result = await api.logout()
    if (result.ok) return onSignedOut()
    stop()
    setSignOutFailed(true)
    setSignOutFailures((n) => n + 1)
  }

  const documents = [
    { href: '/legal/terms', title: t.termsTitle },
    { href: '/legal/privacy', title: t.privacyTitle },
  ]

  return (
    <div className={styles.page}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
        {t.termsUpdated}
      </h1>
      <div className={`${styles.card} ${styles.confirm}`}>
        <p className={styles.lead}>{t.termsUpdatedHint}</p>
        <ul className={styles.documents}>
          {documents.map(({ href, title }) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noopener" className={styles.document}>
                {title}
              </a>
            </li>
          ))}
        </ul>
        <div ref={agreeActions} className={form.actions}>
          {agreeFailure && (
            // key：同样的提示再次出现也换成新节点，读屏才会再念
            <FormAlert key={agreeFailures} tone={agreeFailure.tone} live="alert">
              {agreeFailure.text}
            </FormAlert>
          )}
          <button
            type="button"
            className={form.primaryButton}
            aria-disabled={pending !== null || undefined}
            onClick={() => void agree()}
          >
            {pending === 'agree' ? t.agreeing : t.agreeAndContinue}
          </button>
        </div>
        <div ref={signOutActions} className={form.actions}>
          {signOutFailed && <FormAlert tone="danger">{t.signOutFailed}</FormAlert>}
          <button
            type="button"
            className={form.secondaryButton}
            aria-disabled={pending !== null || undefined}
            onClick={() => void signOut()}
          >
            {pending === 'signOut' ? t.signingOut : t.signOut}
          </button>
        </div>
      </div>
      <a href="/account" className={styles.entry}>
        {t.manageAccount}
      </a>
    </div>
  )
}
