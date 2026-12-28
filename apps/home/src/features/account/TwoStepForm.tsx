import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { FormAlert } from '../../components/form/FormAlert'
import { OneTimeCodeField } from '../../components/form/OneTimeCodeField'
import { PasswordField } from '../../components/form/PasswordField'
import { TextField } from '../../components/form/TextField'
import form from '../../components/form/form.module.css'
import { useRevealOnChange } from '../../components/useRevealOnChange'
import type { Failure } from '../../lib/auth-api'
import { useI18n, type MessageKey } from '../../lib/i18n'
import { useLangBound } from '../../lib/i18n/useLangBound'

const PASSWORD_ID = 'totp-password'
const CODE_ID = 'totp-code'

/** null 表示画面已经换掉，或者页面马上离开 */
export type Problem = Failure | MessageKey | null

/** 两步验证各步共用：密码、验证码（按需），提交和取消 */
export function TwoStepForm({
  password: askPassword = false,
  code: askCode,
  submitLabel,
  disabled,
  onSubmit,
  onCancel,
}: {
  password?: boolean
  /** totp 只认验证器里的验证码；any 也认恢复码 */
  code?: 'totp' | 'any'
  submitLabel: string
  /** 页面正在退出或注销 */
  disabled: boolean
  onSubmit(input: { password: string; code: string }): Promise<Problem>
  onCancel(): void
}) {
  const { t } = useI18n()
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<{ password?: MessageKey; code?: MessageKey }>({})
  // 提交次数，给字段错误换节点用
  const [submits, setSubmits] = useState(0)
  // 服务端给的是某种语言的文字，换语言就丢；自己的提示存键名，换语言继续显示
  const [serverMessage, setServerMessage] = useLangBound<string>()
  const [messageKey, setMessageKey] = useState<MessageKey | null>(null)
  const [failures, setFailures] = useState(0)
  const [pending, setPending] = useState(false)
  // state 要等重新渲染才生效，挡不住连点
  const busy = useRef(false)
  const formElement = useRef<HTMLFormElement>(null)
  const actions = useRef<HTMLDivElement>(null)
  useRevealOnChange(actions, failures)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current || disabled) return
    const invalid: typeof errors = {
      password: askPassword && password === '' ? 'passwordRequired' : undefined,
      code: askCode && code.trim() === '' ? 'totpCodeRequired' : undefined,
    }
    setErrors(invalid)
    setSubmits((n) => n + 1)
    setServerMessage(null)
    setMessageKey(null)
    const first = invalid.password ? PASSWORD_ID : invalid.code && CODE_ID
    if (first) {
      formElement.current?.querySelector<HTMLInputElement>(`[name=${first}]`)?.focus()
      return
    }

    busy.current = true
    setPending(true)
    const problem = await onSubmit({ password, code: code.trim() })
    // 按钮保持进行中，直到画面换掉
    if (problem === null) return
    busy.current = false
    setPending(false)
    if (typeof problem === 'string') setMessageKey(problem)
    else if (problem.message === null) setMessageKey('serviceUnavailable')
    else setServerMessage(problem.message)
    setFailures((n) => n + 1)
  }

  const failure: ReactNode = serverMessage ?? (messageKey && t[messageKey])
  const codeField = {
    id: CODE_ID,
    value: code,
    onChange(value: string) {
      setCode(value)
      setErrors({ ...errors, code: undefined })
    },
    error: errors.code && t[errors.code],
    errorKey: submits,
  }

  return (
    // noValidate：用本页自己的提示，不用浏览器的气泡
    <form
      ref={formElement}
      noValidate
      className={form.form}
      onSubmit={(event) => void submit(event)}
    >
      {askPassword && (
        <PasswordField
          id={PASSWORD_ID}
          label={t.password}
          autoComplete="current-password"
          value={password}
          onChange={(value) => {
            setPassword(value)
            setErrors({ ...errors, password: undefined })
          }}
          error={errors.password && t[errors.password]}
          errorKey={submits}
        />
      )}
      {askCode === 'any' && <OneTimeCodeField {...codeField} />}
      {askCode === 'totp' && (
        <TextField
          {...codeField}
          label={t.code}
          inputMode="numeric"
          autoComplete="one-time-code"
          hint={t.totpAppCodeHint}
        />
      )}
      <div ref={actions} className={form.actions}>
        {failure && (
          <FormAlert key={failures} tone="danger">
            {failure}
          </FormAlert>
        )}
        <button
          type="submit"
          className={form.primaryButton}
          aria-disabled={pending || disabled || undefined}
        >
          {pending ? t.agreeing : submitLabel}
        </button>
        <button
          type="button"
          className={form.secondaryButton}
          aria-disabled={pending || undefined}
          onClick={() => {
            if (!pending) onCancel()
          }}
        >
          {t.cancel}
        </button>
      </div>
    </form>
  )
}
