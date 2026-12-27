// 两步验证里只显示一次的内容：密钥、二维码、恢复码。都只在组件里，离开画面就没了
import { Fragment, useEffect, useRef, useState, type RefObject } from 'react'
import { FormAlert } from '../../components/form/FormAlert'
import { LiveStatus } from '../../components/form/LiveStatus'
import form from '../../components/form/form.module.css'
import type { TotpSetup } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { qrPath } from '../../lib/qr'
import styles from './TwoStepPanel.module.css'

/** 复制 text。复制不了时选中 source，用户可以自己复制 */
function useCopy(text: string, source: RefObject<HTMLElement | null>) {
  const { t } = useI18n()
  // n：再点一次也换成新节点，读屏才会再念
  const [result, setResult] = useState<{ copied: boolean; n: number } | null>(null)

  async function copy() {
    let copied = true
    try {
      // 不是 https 或浏览器太旧时没有 clipboard，同样算失败
      await navigator.clipboard.writeText(text)
    } catch {
      copied = false
      if (source.current) window.getSelection()?.selectAllChildren(source.current)
    }
    setResult((prev) => ({ copied, n: (prev?.n ?? 0) + 1 }))
  }

  const feedback = (
    <>
      <LiveStatus>
        {result?.copied && (
          <span key={result.n} className={styles.copied}>
            {t.totpCopied}
          </span>
        )}
      </LiveStatus>
      {result && !result.copied && (
        <FormAlert key={result.n} tone="danger">
          {t.totpCopyFailed}
        </FormAlert>
      )}
    </>
  )
  return { copy, feedback }
}

export function SecretKey({ secret, otpauthUri }: TotpSetup) {
  const { t } = useI18n()
  const key = useRef<HTMLElement>(null)
  const { copy, feedback } = useCopy(secret, key)
  return (
    <div className={form.actions}>
      <p className={styles.label}>{t.totpSecret}</p>
      <code ref={key} className={styles.secret}>
        {/* 间隔用外边距画：手动选中复制时也不带空格 */}
        {secret.match(/.{1,4}/g)?.map((group, i) => (
          <Fragment key={i}>
            <span>{group}</span>
            <wbr />
          </Fragment>
        ))}
      </code>
      <div className={styles.buttons}>
        <button type="button" className={form.secondaryButton} onClick={() => void copy()}>
          {t.totpCopySecret}
        </button>
        {otpauthUri.startsWith('otpauth://') && (
          <a href={otpauthUri} className={form.secondaryButton}>
            {t.totpOpenApp}
          </a>
        )}
      </div>
      {feedback}
    </div>
  )
}

export function QrCode({ text }: { text: string }) {
  const { t } = useI18n()
  const [qr, setQr] = useState<Awaited<ReturnType<typeof qrPath>> | 'failed' | null>(null)
  useEffect(() => {
    let current = true
    qrPath(text).then(
      (value) => current && setQr(value),
      () => current && setQr('failed'),
    )
    return () => {
      current = false
    }
  }, [text])

  if (qr === 'failed') return <p className={styles.text}>{t.totpQrFailed}</p>
  return (
    // 没画好时也占着位置，免得内容跳动
    <div className={styles.qr}>
      {qr && (
        <svg role="img" aria-label={t.totpQr} viewBox={`0 0 ${qr.size} ${qr.size}`}>
          <path d={qr.path} />
        </svg>
      )}
    </div>
  )
}

export function RecoveryCodes({ codes, onSaved }: { codes: string[]; onSaved(): void }) {
  const { t } = useI18n()
  const list = useRef<HTMLUListElement>(null)
  const { copy, feedback } = useCopy(codes.join('\n'), list)

  // iPhone 没有这个确认，所以账号页同时停用退出和注销
  useEffect(() => {
    const confirmLeaving = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', confirmLeaving)
    return () => window.removeEventListener('beforeunload', confirmLeaving)
  }, [])

  return (
    <>
      <ul ref={list} className={styles.codes}>
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className={form.actions}>
        <button type="button" className={form.secondaryButton} onClick={() => void copy()}>
          {t.totpCopyCodes}
        </button>
        {feedback}
        <button type="button" className={form.primaryButton} onClick={onSaved}>
          {t.totpSaved}
        </button>
      </div>
    </>
  )
}
