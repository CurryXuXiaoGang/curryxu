import { useRef, useState, type FormEvent } from 'react'
import { FormAlert } from '../../components/form/FormAlert'
import { LiveStatus } from '../../components/form/LiveStatus'
import { PasswordField } from '../../components/form/PasswordField'
import { TextField } from '../../components/form/TextField'
import form from '../../components/form/form.module.css'
import { useRevealOnChange } from '../../components/useRevealOnChange'
import type { AuthApi } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { useLangBound } from '../../lib/i18n/useLangBound'
import { navigate } from '../../lib/navigate'
import { CodeField } from './CodeField'
import { useSendCode } from './useSendCode'
import { isValidEmail, normalizeCode, validateReset } from './validation'

type Field = 'email' | 'code' | 'password'

export function ResetPasswordForm({ api, destination }: { api: AuthApi; destination: string }) {
  const { t } = useI18n()
  const [values, setValues] = useState({ email: '', code: '', password: '' })
  const [fieldError, setFieldError] = useLangBound<{ field: Field; text: string; seq: number }>()
  // 同样的字段错误再次出现也要换节点
  const errorSeq = useRef(0)
  // 两个按钮各有各的提示，一个请求的结果不会盖掉另一个的
  const [codeFailure, setCodeFailure] = useLangBound<string>()
  const [submitFailure, setSubmitFailure] = useLangBound<string>()
  const [codeSent, setCodeSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // state 要等重新渲染才生效，挡不住连点
  const submitBusy = useRef(false)
  const sender = useSendCode(api, 'reset_password', values.email)

  const formElement = useRef<HTMLFormElement>(null)
  const codeGroup = useRef<HTMLDivElement>(null)
  const submitGroup = useRef<HTMLDivElement>(null)
  // 同样的提示再次出现也要再滚动一次
  const [codeFailures, setCodeFailures] = useState(0)
  const [submitFailures, setSubmitFailures] = useState(0)
  useRevealOnChange(codeGroup, codeFailures)
  useRevealOnChange(submitGroup, submitFailures)

  function failField(field: Field, text: string) {
    errorSeq.current += 1
    setFieldError({ field, text, seq: errorSeq.current })
    formElement.current?.querySelector<HTMLInputElement>(`[name=${field}]`)?.focus()
  }

  async function sendCode() {
    if (submitBusy.current || sender.blocked()) return
    setFieldError(null)
    setCodeFailure(null)
    setCodeSent(false)
    if (!isValidEmail(values.email)) return failField('email', t.emailInvalid)

    const result = await sender.send()
    if (result === null) return
    if (result.ok) return setCodeSent(true)
    setCodeFailure(result.message ?? t.serviceUnavailable)
    setCodeFailures((n) => n + 1)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitBusy.current) return
    setFieldError(null)
    setCodeFailure(null)
    setSubmitFailure(null)
    const invalid = validateReset({ ...values, newPassword: values.password })
    if (invalid) return failField(invalid.field, t[invalid.message])

    submitBusy.current = true
    setSubmitting(true)
    const result = await api.resetPassword({
      email: values.email.trim(),
      code: normalizeCode(values.code),
      newPassword: values.password,
    })
    // 成功后按钮保持进行中：页面马上离开
    if (result.ok) return navigate.replace(destination)
    submitBusy.current = false
    setSubmitting(false)
    setSubmitFailure(result.message ?? t.serviceUnavailable)
    setSubmitFailures((n) => n + 1)
  }

  const bind = (field: Field) => ({
    value: values[field],
    onChange(value: string) {
      setValues((current) => ({ ...current, [field]: value }))
      setFieldError((error) => (error?.field === field ? null : error))
      if (field === 'email') {
        // 「已发送」和发送失败说的都是改之前的邮箱
        setCodeSent(false)
        setCodeFailure(null)
      }
    },
  })
  const errorOf = (field: Field) => (fieldError?.field === field ? fieldError.text : undefined)

  return (
    // noValidate：用本页自己的提示，不用浏览器的气泡
    <form
      ref={formElement}
      noValidate
      className={form.form}
      onSubmit={(event) => void submit(event)}
    >
      <TextField
        {...bind('email')}
        id="email"
        label={t.email}
        type="email"
        autoComplete="email"
        error={errorOf('email')}
        errorKey={fieldError?.seq}
      />
      <div ref={codeGroup} className={form.actions}>
        <CodeField
          {...bind('code')}
          error={errorOf('code')}
          errorKey={fieldError?.seq}
          sending={sender.sending}
          secondsLeft={sender.secondsLeft}
          disabled={submitting}
          onSend={() => void sendCode()}
        />
        {codeFailure && <FormAlert tone="danger">{codeFailure}</FormAlert>}
        <LiveStatus>
          {codeSent && (
            <FormAlert tone="success" live={false}>
              {t.codeSentIfRegistered}
            </FormAlert>
          )}
        </LiveStatus>
      </div>
      <PasswordField
        {...bind('password')}
        id="password"
        label={t.newPassword}
        autoComplete="new-password"
        error={errorOf('password')}
        errorKey={fieldError?.seq}
      />
      <div ref={submitGroup} className={form.actions}>
        {submitFailure && <FormAlert tone="danger">{submitFailure}</FormAlert>}
        <button
          type="submit"
          className={form.primaryButton}
          aria-disabled={submitting || undefined}
        >
          {submitting ? t.resettingPassword : t.resetPassword}
        </button>
      </div>
    </form>
  )
}
