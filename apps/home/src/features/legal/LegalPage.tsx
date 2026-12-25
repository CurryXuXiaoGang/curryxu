import { useEffect, useState } from 'react'
import { Delayed } from '../../components/Delayed'
import { createAuthApi, type AuthApi } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { LegalBody } from './LegalBody'
import styles from './legal.module.css'

type Loaded = Awaited<ReturnType<AuthApi['legalDocument']>>

export function LegalPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const { lang, t } = useI18n()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Loaded | null>(null)

  useEffect(() => {
    let current = true
    void createAuthApi({ lang })
      .legalDocument(kind)
      .then((loaded) => {
        if (current) setResult(loaded)
      })
    return () => {
      current = false
    }
  }, [kind, lang, attempt])

  function retry() {
    setResult(null)
    setAttempt(attempt + 1)
  }

  return (
    <article className={styles.page}>
      <h1 className={styles.title}>{kind === 'terms' ? t.termsTitle : t.privacyTitle}</h1>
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
          <LegalBody html={result.value.html} lang={result.value.language} />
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
