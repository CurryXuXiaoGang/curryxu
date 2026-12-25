import type { HTMLAttributes, ReactNode } from 'react'
import styles from './form.module.css'

export function TextField({
  id,
  label,
  type = 'text',
  value,
  onChange,
  error,
  errorKey,
  autoComplete,
  inputMode,
  action,
}: {
  /** 同时用作 name，提交时按它找到出错的框 */
  id: string
  label: string
  type?: 'text' | 'email'
  value: string
  onChange(value: string): void
  error?: ReactNode
  /** 每次提交都换值：同样的错误再次出现也换成新节点，读屏才会再念 */
  errorKey?: number
  autoComplete?: string
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode']
  /** 与输入框同一行的按钮 */
  action?: ReactNode
}) {
  const errorId = `${id}-error`
  const input = (
    <input
      id={id}
      name={id}
      type={type}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={styles.input}
      autoComplete={autoComplete}
      inputMode={inputMode}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
    />
  )
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {action ? (
        <div className={styles.inputRow}>
          {input}
          {action}
        </div>
      ) : (
        input
      )}
      {error && (
        <span key={errorKey} id={errorId} role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </div>
  )
}
