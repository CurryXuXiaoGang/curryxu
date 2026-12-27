import { useEffect, useRef, useState } from 'react'
import { Delayed } from '../../components/Delayed'
import { createAuthApi, type AuthApi } from '../../lib/auth-api'
import { useI18n, type Lang } from '../../lib/i18n'
import { LegalBody } from './LegalBody'
import styles from './legal.module.css'

type Loaded = Awaited<ReturnType<AuthApi['legalDocument']>>

export function LegalPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const { lang, t } = useI18n()
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<{ lang: Lang; result: Loaded } | null>(null)
  // 别的语言取回来的正文当作还没加载
  const result = loaded?.lang === lang ? loaded.result : null

  useEffect(() => {
    let current = true
    void createAuthApi({ lang })
      .legalDocument(kind)
      .then((reply) => {
        if (current) setLoaded({ lang, result: reply })
      })
    return () => {
      current = false
    }
  }, [kind, lang, attempt])

  const title = kind === 'terms' ? t.termsTitle : t.privacyTitle
  const heading = useRef<HTMLHeadingElement>(null)
  function retry() {
    // 「重试」马上消失，焦点不能跟着丢
    heading.current?.focus()
    setLoaded(null)
    setAttempt(attempt + 1)
  }

  return (
    <article className={styles.page}>
      <h1 ref={heading} tabIndex={-1} className={styles.title}>
        {title}
      </h1>
      {result === null ? (
        <Delayed>
          <div role="status" className={styles.skeleton}>
            <span className={styles.srOnly}>{t.legalLoading}</span>
          </div>
        </Delayed>
      ) : result.ok ? (
        <>
          <p className={styles.version}>
            {t.legalVersion} {result.value.version}
          </p>
          <LegalBody html={result.value.html} lang={result.value.language} title={title} />
        </>
      ) : (
        <div className={styles.failure}>
          <p role="alert" className={styles.alert}>
            {t.legalLoadFailed}
          </p>
          <button type="button" className={styles.retry} onClick={retry}>
            {t.retry}
          </button>
        </div>
      )}
    </article>
  )
}
