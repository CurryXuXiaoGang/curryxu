import { TextField } from '../../components/form/TextField'
import form from '../../components/form/form.module.css'
import { useI18n } from '../../lib/i18n'

/** 验证码框和同一行的「获取验证码」 */
export function CodeField({
  value,
  onChange,
  error,
  errorKey,
  sending,
  secondsLeft,
  disabled,
  onSend,
}: {
  value: string
  onChange(value: string): void
  error?: string
  errorKey?: number
  sending: boolean
  secondsLeft: number
  /** 表单正在提交：新验证码会让正在提交的那个作废 */
  disabled: boolean
  onSend(): void
}) {
  const { t } = useI18n()
  let label = t.sendCode
  if (sending) label = t.sendingCode
  else if (secondsLeft > 0) label = t.resendIn.replace('{seconds}', String(secondsLeft))

  return (
    <TextField
      id="code"
      label={t.code}
      value={value}
      onChange={onChange}
      inputMode="numeric"
      autoComplete="one-time-code"
      error={error}
      errorKey={errorKey}
      action={
        <button
          type="button"
          className={`${form.secondaryButton} ${form.codeButton}`}
          aria-disabled={sending || disabled || secondsLeft > 0 || undefined}
          onClick={onSend}
        >
          {label}
        </button>
      }
    />
  )
}
