import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useI18n } from '../../lib/i18n'
import styles from './form.module.css'
import { TextField } from './TextField'

/**
 * 两步验证的「验证码」框，也能填恢复码。
 * 默认数字键盘并接受系统自动填充；数字键盘打不出恢复码里的字母，所以可以切成文字键盘。
 */
export function OneTimeCodeField({
  id,
  value,
  onChange,
  error,
  errorKey,
}: {
  /** 同时用作 name，提交时按它找到出错的框 */
  id: string
  value: string
  onChange(value: string): void
  error?: string
  errorKey?: number
}) {
  const { t } = useI18n()
  const [recovery, setRecovery] = useState(false)
  const field = useRef<HTMLDivElement>(null)

  function toggle() {
    // 要在这次点击里重新聚焦，iPhone 才会换一个键盘
    flushSync(() => setRecovery(!recovery))
    const input = field.current?.querySelector('input')
    input?.blur()
    input?.focus()
  }

  return (
    <div ref={field} className={styles.field}>
      <TextField
        id={id}
        label={t.code}
        value={value}
        onChange={onChange}
        inputMode={recovery ? 'text' : 'numeric'}
        autoComplete={recovery ? 'off' : 'one-time-code'}
        verbatim={recovery}
        hint={t.totpHint}
        error={error}
        errorKey={errorKey}
      />
      <button type="button" className={styles.textButton} onClick={toggle}>
        {recovery ? t.totpUseAuthenticator : t.totpUseRecovery}
      </button>
    </div>
  )
}
