import { useState } from 'react'
import { useI18n } from '../../lib/i18n'
import styles from './form.module.css'

export function PasswordField({
  id,
  label,
  value,
  onChange,
  error,
  autoComplete,
}: {
  /** 同时用作 name，提交时按它找到出错的框 */
  id: string
  label: string
  value: string
  onChange(value: string): void
  error?: string
  autoComplete: 'current-password' | 'new-password'
}) {
  const { t } = useI18n()
  const [visible, setVisible] = useState(false)
  const errorId = `${id}-error`
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={styles.passwordWrapper}>
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`${styles.input} ${styles.passwordInput}`}
          autoComplete={autoComplete}
          // 显示密码时，手机键盘不要自动大写和纠错
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <button type="button" className={styles.toggleButton} onClick={() => setVisible(!visible)}>
          {visible ? t.hidePassword : t.showPassword}
        </button>
      </div>
      {error && (
        <span id={errorId} role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </div>
  )
}
