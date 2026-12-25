import { useRef, useState, type FormEvent } from 'react'
import { FormAlert } from '../../components/form/FormAlert'
import { PasswordField } from '../../components/form/PasswordField'
import { TextField } from '../../components/form/TextField'
import form from '../../components/form/form.module.css'
import { useRevealOnChange } from '../../components/useRevealOnChange'
import type { AuthApi } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { navigate } from '../../lib/navigate'
import styles from './sign-in.module.css'
import { useCooldown } from './useCooldown'
import { useTermsVersion } from './useTermsVersion'
import { isValidEmail, normalizeCode, validateRegister } from './validation'

type Field = 'email' | 'code' | 'nickname' | 'password'
type FieldError = { field: Field; text: string; registered?: true }
/** 按钮旁的提示。at 是哪个按钮；unagreed、termsChanged 勾选协议后消失 */
type Notice = {
  at: 'code' | 'submit'
  kind: 'unagreed' | 'termsChanged' | 'failure'
  text: string
}

const NOTICE_ID = 'register-notice'

export function RegisterForm({
  api,
  destination,
  loginHref,
}: {
  api: AuthApi
  destination: string
  loginHref: string
}) {
  const { t } = useI18n()
  const { version, reload } = useTermsVersion(api)
  const { secondsLeft, start: startCooldown } = useCooldown()
  const [values, setValues] = useState({ email: '', code: '', nickname: '', password: '' })
  const [agreed, setAgreed] = useState(false)
  const [fieldError, setFieldError] = useState<FieldError | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [codeSent, setCodeSent] = useState(false)
  const [sending, setSending] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // state 要等重新渲染才生效，挡不住连点
  const sendBusy = useRef(false)
  const submitBusy = useRef(false)

  const formElement = useRef<HTMLFormElement>(null)
  const checkbox = useRef<HTMLInputElement>(null)
  const codeGroup = useRef<HTMLDivElement>(null)
  const agreement = useRef<HTMLLabelElement>(null)
  const submitGroup = useRef<HTMLDivElement>(null)
  // 同样的提示再次出现也要再滚动一次
  const [reveals, setReveals] = useState({ code: 0, agreement: 0, submit: 0 })
  useRevealOnChange(codeGroup, reveals.code)
  useRevealOnChange(agreement, reveals.agreement)
  useRevealOnChange(submitGroup, reveals.submit)

  function showNotice(next: Notice) {
    setNotice(next)
    // 「获取验证码」旁的协议提示已经在眼前，要滚出来的是下面的勾选框
    const target = next.at === 'code' && next.kind === 'unagreed' ? 'agreement' : next.at
    setReveals((counts) => ({ ...counts, [target]: counts[target] + 1 }))
  }

  function requireAgreement(at: Notice['at']) {
    showNotice({ at, kind: 'unagreed', text: t.agreementRequired })
    checkbox.current?.focus({ preventScroll: true })
  }

  function failField(error: FieldError) {
    setFieldError(error)
    formElement.current?.querySelector<HTMLInputElement>(`[name=${error.field}]`)?.focus()
  }

  async function sendCode() {
    if (sendBusy.current || submitBusy.current || secondsLeft > 0) return
    setFieldError(null)
    setNotice(null)
    setCodeSent(false)
    if (!agreed) return requireAgreement('code')
    if (!isValidEmail(values.email)) return failField({ field: 'email', text: t.emailInvalid })

    sendBusy.current = true
    setSending(true)
    const result = await api.sendCode({ email: values.email.trim(), purpose: 'register' })
    sendBusy.current = false
    setSending(false)
    if (result.ok) {
      setCodeSent(true)
      startCooldown(result.value.resendAfterSeconds)
      return
    }
    const text = result.message ?? t.serviceUnavailable
    if (result.status === 409) return failField({ field: 'email', text, registered: true })
    showNotice({ at: 'code', kind: 'failure', text })
    if (result.retryAfterSeconds !== undefined) startCooldown(result.retryAfterSeconds)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitBusy.current) return
    setFieldError(null)
    setNotice(null)
    const invalid = validateRegister({ agreed, ...values })
    if (invalid?.field === 'agreed') return requireAgreement('submit')
    if (invalid) return failField({ field: invalid.field, text: t[invalid.message] })
    if (version === null) {
      void reload()
      return showNotice({ at: 'submit', kind: 'failure', text: t.serviceUnavailable })
    }

    submitBusy.current = true
    setSubmitting(true)
    const result = await api.register({
      email: values.email.trim(),
      code: normalizeCode(values.code),
      password: values.password,
      nickname: values.nickname.trim(),
      termsVersion: version,
    })
    // 成功后按钮保持进行中：页面马上离开
    if (result.ok) return navigate.replace(destination)

    // 400 可能是协议更新了：重新取一次，变了就请用户重新阅读
    const latest = result.status === 400 ? await reload() : null
    submitBusy.current = false
    setSubmitting(false)
    if (latest !== null && latest !== version) {
      setAgreed(false)
      return showNotice({ at: 'submit', kind: 'termsChanged', text: t.termsChanged })
    }
    showNotice({ at: 'submit', kind: 'failure', text: result.message ?? t.serviceUnavailable })
  }

  const bind = (field: Field) => ({
    id: field,
    value: values[field],
    onChange(value: string) {
      setValues((current) => ({ ...current, [field]: value }))
      setFieldError((error) => (error?.field === field ? null : error))
    },
  })
  const errorOf = (field: Field) => (fieldError?.field === field ? fieldError.text : undefined)
  const noticeAt = (at: Notice['at']) =>
    notice?.at === at && (
      <FormAlert id={NOTICE_ID} tone={notice.kind === 'termsChanged' ? 'info' : 'danger'}>
        {notice.text}
      </FormAlert>
    )
  const unagreed = notice?.kind === 'unagreed'

  let codeLabel = t.sendCode
  if (sending) codeLabel = t.sendingCode
  else if (secondsLeft > 0) codeLabel = t.resendIn.replace('{seconds}', String(secondsLeft))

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
        label={t.email}
        type="email"
        autoComplete="email"
        error={
          fieldError?.registered ? (
            <>
              {fieldError.text}
              <a href={loginHref} className={styles.inlineEntry}>
                {t.goSignIn}
              </a>
            </>
          ) : (
            errorOf('email')
          )
        }
      />
      <div ref={codeGroup} className={form.actions}>
        <TextField
          {...bind('code')}
          label={t.code}
          inputMode="numeric"
          autoComplete="one-time-code"
          error={errorOf('code')}
          action={
            <button
              type="button"
              className={`${form.secondaryButton} ${form.codeButton}`}
              aria-disabled={sending || submitting || secondsLeft > 0 || undefined}
              onClick={() => void sendCode()}
            >
              {codeLabel}
            </button>
          }
        />
        {noticeAt('code')}
        {codeSent && <FormAlert tone="success">{t.codeSent}</FormAlert>}
      </div>
      <TextField
        {...bind('nickname')}
        label={t.nickname}
        autoComplete="nickname"
        error={errorOf('nickname')}
      />
      <PasswordField
        {...bind('password')}
        label={t.password}
        autoComplete="new-password"
        error={errorOf('password')}
      />
      <div ref={submitGroup} className={styles.submitGroup}>
        <label ref={agreement} className={styles.agreement}>
          <input
            ref={checkbox}
            type="checkbox"
            className={styles.checkbox}
            checked={agreed}
            onChange={(event) => {
              setAgreed(event.target.checked)
              if (event.target.checked && notice?.kind !== 'failure') setNotice(null)
            }}
            aria-invalid={unagreed || undefined}
            aria-describedby={unagreed ? NOTICE_ID : undefined}
          />
          <span>
            {t.agreementBefore}
            <a href="/legal/terms" target="_blank" rel="noopener">
              {t.agreementTerms}
            </a>
            {t.agreementBetween}
            <a href="/legal/privacy" target="_blank" rel="noopener">
              {t.agreementPrivacy}
            </a>
          </span>
        </label>
        <div className={form.actions}>
          {noticeAt('submit')}
          <button
            type="submit"
            className={form.primaryButton}
            aria-disabled={submitting || undefined}
          >
            {submitting ? t.registering : t.registerAndSignIn}
          </button>
        </div>
      </div>
    </form>
  )
}
