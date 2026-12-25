import { useEffect, useState } from 'react'
import { createAuthApi, type AuthApi } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { LegalBody } from './LegalBody'
import styles from './legal.module.css'

type Loaded = Awaited<ReturnType<AuthApi['legalDocument']>>

/** 设计基线 §6：请求超过 1 秒才显示骨架屏 */
function Skeleton({ label }: { label: string }) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), 1000)
    return () => clearTimeout(timer)
  }, [])
  if (!shown) return null
  return (
    <div role="status" className={styles.skeleton}>
      <span className={styles.srOnly}>{label}</span>
    </div>
  )
}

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
        <Skeleton label={t.legalLoading} />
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
