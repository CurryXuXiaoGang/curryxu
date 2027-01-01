import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Delayed } from '../../components/Delayed'
import { FormAlert } from '../../components/form/FormAlert'
import form from '../../components/form/form.module.css'
import { useBackCacheRestore } from '../../components/useBackCacheRestore'
import { createAuthApi, type AuthApi } from '../../lib/auth-api'
import { origins } from '../../lib/config/origins'
import { useI18n } from '../../lib/i18n'
import { navigate } from '../../lib/navigate'
import { withNext } from '../../lib/next-url'
import { notifySessionChanged } from '../../lib/session-changed'
import { AccountPanel } from './AccountPanel'
import { AccountSkeleton } from './AccountSkeleton'
import styles from './account.module.css'

const LOGIN_HREF = withNext('/login', `${origins.home}/account`)

type Loaded = Awaited<ReturnType<AuthApi['session']>>

export function AccountPage() {
  const { lang, t } = useI18n()
  const api = useMemo(() => createAuthApi({ lang }), [lang])
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Loaded | null>(null)

  const started = useRef<{
    attempt: number
    result: Promise<Loaded>
    applied: boolean
    /** 这次是点「重试」发的 */
    retried: boolean
  } | null>(null)
  const retrying = useRef(false)

  useEffect(() => {
    // 每次尝试只查一次、只用一次：切换语言会换 api、重跑这里，不能因此丢掉已经显示的面板
    if (started.current?.attempt !== attempt) {
      const retried = retrying.current
      retrying.current = false
      started.current = { attempt, result: api.session(), applied: false, retried }
    }
    const check = started.current
    let current = true
    void check.result.then((loaded) => {
      if (!current || check.applied) return
      check.applied = true
      setResult(loaded)
      if (!loaded.ok) return
      if (loaded.value.status === 'anonymous') navigate.replace(LOGIN_HREF)
      // 页眉那次查询多半也失败了，让它再查一次
      else if (check.retried) notifySessionChanged()
    })
    return () => {
      current = false
    }
  }, [api, attempt])

  const restart = useCallback(() => {
    setResult(null)
    setAttempt((n) => n + 1)
  }, [])
  useBackCacheRestore(restart)

  const heading = useRef<HTMLHeadingElement>(null)
  function retry() {
    // 「重试」马上消失，焦点不能跟着丢
    heading.current?.focus()
    retrying.current = true
    restart()
  }

  let content = (
    <Delayed>
      <AccountSkeleton />
    </Delayed>
  )
  if (result && !result.ok) {
    content = (
      <div className={styles.failed}>
        <FormAlert tone="danger">{t.serviceUnavailable}</FormAlert>
        <button type="button" className={form.secondaryButton} onClick={retry}>
          {t.retry}
        </button>
      </div>
    )
  } else if (result?.ok && result.value.status !== 'anonymous') {
    // 未登录时保持「正在检查」的样子，直到跳走
    content = (
      <AccountPanel
        api={api}
        user={result.value.user}
        status={result.value.status}
        totpEnabled={result.value.totpEnabled}
        owner={result.value.owner}
        loginHref={LOGIN_HREF}
      />
    )
  }

  return (
    <div className={styles.page}>
      <h1 ref={heading} tabIndex={-1} className={styles.srOnly}>
        {t.account}
      </h1>
      {content}
    </div>
  )
}
