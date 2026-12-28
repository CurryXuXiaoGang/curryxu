import { useRef, useState, type FormEvent } from 'react'
import { FormAlert } from '../../components/form/FormAlert'
import { LiveStatus } from '../../components/form/LiveStatus'
import { PasswordField } from '../../components/form/PasswordField'
import { TextField } from '../../components/form/TextField'
import form from '../../components/form/form.module.css'
import { useRevealOnChange } from '../../components/useRevealOnChange'
import type { AuthApi } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { tieVisitLang } from '../../lib/i18n/detect'
import { useLangBound } from '../../lib/i18n/useLangBound'
import { navigate } from '../../lib/navigate'
import styles from './sign-in.module.css'
import { CodeField } from './CodeField'
import { useSendCode } from './useSendCode'
import { useTermsVersion } from './useTermsVersion'
import { isValidEmail, normalizeCode, validateRegister } from './validation'

type Field = 'email' | 'code' | 'nickname' | 'password'
type FieldError = { field: Field; text: string; registered?: true; seq: number }
/** 按钮旁的提示；unagreed 勾选协议后消失 */
type Notice = { kind: 'unagreed' | 'failure'; text: string }
/** seq 每次都不同：同样的提示再次出现也要换成新节点，读屏才会再念 */
type ShownNotice = Notice & { seq: number }
type Notices = Record<At, ShownNotice | null>
/** 哪个按钮。两个按钮各有各的提示位置，一个请求的结果不会盖掉另一个的 */
type At = 'code' | 'submit'

const NONE: Record<At, null> = { code: null, submit: null }

const noticeId = (at: At) => `register-${at}-notice`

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
  const [values, setValues] = useState({ email: '', code: '', nickname: '', password: '' })
  const [agreed, setAgreed] = useState(false)
  const [fieldError, setFieldError] = useLangBound<FieldError>()
  // null 表示两处都没有提示
  const [notices, setNotices] = useLangBound<Notices>()
  // 不按语言绑定：勾选被取消了，切换语言也得说得出原因
  const [termsChanged, setTermsChanged] = useState(false)
  const [codeSent, setCodeSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const sender = useSendCode(api, 'register', values.email)
  // state 要等重新渲染才生效，挡不住连点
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

  const noticeSeq = useRef(0)
  const setNotice = (at: At, next: ShownNotice | null) =>
    setNotices((current) => ({ ...NONE, ...current, [at]: next }))

  function showNotice(at: At, next: Notice) {
    noticeSeq.current += 1
    setNotice(at, { ...next, seq: noticeSeq.current })
    // 「获取验证码」旁的协议提示已经在眼前，要滚出来的是下面的勾选框
    const target = at === 'code' && next.kind === 'unagreed' ? 'agreement' : at
    setReveals((counts) => ({ ...counts, [target]: counts[target] + 1 }))
  }

  function requireAgreement(at: At) {
    // 协议提示只留一条
    const other = at === 'code' ? 'submit' : 'code'
    if (notices?.[other]?.kind === 'unagreed') setNotice(other, null)
    showNotice(at, { kind: 'unagreed', text: t.agreementRequired })
    checkbox.current?.focus({ preventScroll: true })
  }

  function failField(error: Omit<FieldError, 'seq'>) {
    noticeSeq.current += 1
    setFieldError({ ...error, seq: noticeSeq.current })
    formElement.current?.querySelector<HTMLInputElement>(`[name=${error.field}]`)?.focus()
  }

  async function sendCode() {
    if (submitBusy.current || sender.blocked()) return
    setFieldError(null)
    setNotice('code', null)
    setCodeSent(false)
    if (!agreed) return requireAgreement('code')
    if (!isValidEmail(values.email)) return failField({ field: 'email', text: t.emailInvalid })

    const result = await sender.send()
    if (result === null) return
    if (result.ok) return setCodeSent(true)
    const text = result.message ?? t.serviceUnavailable
    if (result.status === 409) return failField({ field: 'email', text, registered: true })
    showNotice('code', { kind: 'failure', text })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitBusy.current) return
    setFieldError(null)
    setNotices(null)
    setTermsChanged(false)
    const invalid = validateRegister({ agreed, ...values })
    if (invalid?.field === 'agreed') return requireAgreement('submit')
    if (invalid) return failField({ field: invalid.field, text: t[invalid.message] })
    if (version === null) {
      void reload()
      return showNotice('submit', { kind: 'failure', text: t.serviceUnavailable })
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
    if (result.ok) {
      tieVisitLang()
      return navigate.replace(destination)
    }

    // 400 可能是协议更新了：重新取一次，变了就请用户重新阅读
    const latest = result.status === 400 ? await reload() : null
    submitBusy.current = false
    setSubmitting(false)
    if (latest !== null && latest !== version) {
      setAgreed(false)
      setTermsChanged(true)
      return setReveals((counts) => ({ ...counts, submit: counts.submit + 1 }))
    }
    showNotice('submit', { kind: 'failure', text: result.message ?? t.serviceUnavailable })
  }

  const bind = (field: Field) => ({
    id: field,
    value: values[field],
    onChange(value: string) {
      setValues((current) => ({ ...current, [field]: value }))
      setFieldError((error) => (error?.field === field ? null : error))
      if (field === 'email') {
        // 「已发送」和发送失败说的都是改之前的邮箱
        setCodeSent(false)
        setNotices((current) =>
          current?.code?.kind === 'failure' ? { ...current, code: null } : current,
        )
      }
    },
  })
  const errorOf = (field: Field) => (fieldError?.field === field ? fieldError.text : undefined)
  const noticeAt = (at: At) => {
    const notice = notices?.[at]
    return (
      notice && (
        <FormAlert key={notice.seq} id={noticeId(at)} tone="danger" live="alert">
          {notice.text}
        </FormAlert>
      )
    )
  }
  const unagreedAt = (['code', 'submit'] as const).find((at) => notices?.[at]?.kind === 'unagreed')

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
        {noticeAt('code')}
        <LiveStatus>
          {codeSent && (
            <FormAlert tone="success" live={false}>
              {t.codeSent}
            </FormAlert>
          )}
        </LiveStatus>
      </div>
      <TextField
        {...bind('nickname')}
        label={t.nickname}
        autoComplete="nickname"
        error={errorOf('nickname')}
        errorKey={fieldError?.seq}
      />
      <PasswordField
        {...bind('password')}
        label={t.password}
        autoComplete="new-password"
        error={errorOf('password')}
        errorKey={fieldError?.seq}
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
              if (!event.target.checked) return
              setTermsChanged(false)
              setNotices(
                (current) =>
                  current && {
                    code: current.code?.kind === 'failure' ? current.code : null,
                    submit: current.submit?.kind === 'failure' ? current.submit : null,
                  },
              )
            }}
            aria-invalid={unagreedAt ? true : undefined}
            aria-describedby={unagreedAt && noticeId(unagreedAt)}
          />
          <span>
            {t.agreementBefore}
            <a href="/legal/terms" target="_blank" rel="opener">
              {t.agreementTerms}
            </a>
            {t.agreementBetween}
            <a href="/legal/privacy" target="_blank" rel="opener">
              {t.agreementPrivacy}
            </a>
          </span>
        </label>
        <div className={form.actions}>
          {termsChanged && (
            <FormAlert tone="info" live="alert">
              {t.termsChanged}
            </FormAlert>
          )}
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
