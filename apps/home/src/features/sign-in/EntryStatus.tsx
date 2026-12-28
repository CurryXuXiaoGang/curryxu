import type { RefObject } from 'react'
import { Delayed } from '../../components/Delayed'
import { FormAlert } from '../../components/form/FormAlert'
import form from '../../components/form/form.module.css'
import { useI18n } from '../../lib/i18n'
import type { Entry } from './entry'
import styles from './sign-in.module.css'

/** 登录页、注册页不显示表单时的样子：还在查、正在跳走、停下来让用户决定、服务不可用 */
export function EntryStatus({
  entry,
  title,
  headingRef,
  onRetry,
}: {
  entry: Entry | null
  title: string
  headingRef: RefObject<HTMLHeadingElement | null>
  onRetry(): void
}) {
  const { t } = useI18n()
  if (entry?.kind === 'signed-in') {
    return (
      <div className={styles.page}>
        <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
          {t.signedIn}
        </h1>
        <a href={entry.href} className={form.primaryButton}>
          {t.continueOn}
        </a>
      </div>
    )
  }
  if (entry?.kind === 'mfa-setup') {
    return (
      <div className={styles.page}>
        <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
          {t.mfaSetupRequired}
        </h1>
        <a href="/account" className={form.primaryButton}>
          {t.account}
        </a>
      </div>
    )
  }
  return (
    <div className={styles.page}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
        {title}
      </h1>
      {entry?.kind === 'unavailable' ? (
        <>
          <FormAlert tone="danger">{t.serviceUnavailable}</FormAlert>
          <button type="button" className={form.secondaryButton} onClick={onRetry}>
            {t.retry}
          </button>
        </>
      ) : (
        <Delayed>
          <p role="status" className={styles.checking}>
            {t.checkingSignIn}
          </p>
        </Delayed>
      )}
    </div>
  )
}
