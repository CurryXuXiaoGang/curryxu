import { useEffect, useRef, useState, type FormEvent } from 'react'
import { FormAlert } from '../../components/form/FormAlert'
import { OneTimeCodeField } from '../../components/form/OneTimeCodeField'
import { PasswordField } from '../../components/form/PasswordField'
import { TextField } from '../../components/form/TextField'
import form from '../../components/form/form.module.css'
import { useRevealOnChange } from '../../components/useRevealOnChange'
import type { AuthApi } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { tieVisitLang } from '../../lib/i18n/detect'
import { useLangBound } from '../../lib/i18n/useLangBound'
import { notifyLoginStarting } from '../../lib/session-changed'
import styles from './sign-in.module.css'
import { validateLogin } from './validation'

const SUPPORT_EMAIL = 'support@curryxu.com'

export function LoginForm({
  api,
  onSignedIn,
  onTermsRequired,
}: {
  api: AuthApi
  onSignedIn(): void
  onTermsRequired(): void
}) {
  const { t } = useI18n()
  const [beforeEmail, afterEmail] = t.totpLostBoth.split('{email}')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // 登录服务要求验证码之后才出现
  const [codeStep, setCodeStep] = useState(false)
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<ReturnType<typeof validateLogin>>({})
  // 提交次数，给字段错误换节点用
  const [submits, setSubmits] = useState(0)
  const [failure, setFailure] = useLangBound<string>()
  const [failures, setFailures] = useState(0)
  const [pending, setPending] = useState(false)
  // state 要等重新渲染才生效，挡不住连点
  const busy = useRef(false)
  // 邮箱、密码改过几次：请求途中改了，回来的失败就过期了
  const edits = useRef(0)
  const actions = useRef<HTMLDivElement>(null)
  useRevealOnChange(actions, failures)
  const formElement = useRef<HTMLFormElement>(null)

  function focusField(name: string) {
    formElement.current?.querySelector<HTMLInputElement>(`[name=${name}]`)?.focus()
  }

  useEffect(() => {
    if (codeStep) focusField('code')
  }, [codeStep])

  /** 换了账号或密码：原来的验证码步骤不再算数 */
  function leaveCodeStep() {
    edits.current++
    if (!codeStep) return
    setCodeStep(false)
    setCode('')
    setFailure(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    const invalid = validateLogin({ email, password, code: codeStep ? code : undefined })
    setErrors(invalid)
    setSubmits((n) => n + 1)
    setFailure(null)
    const first = (['email', 'password', 'code'] as const).find((name) => invalid[name])
    if (first) return focusField(first)

    busy.current = true
    setPending(true)
    const sentCode = codeStep ? code.trim() : undefined
    const edit = edits.current
    notifyLoginStarting()
    const result = await api.login({ email: email.trim(), password, code: sentCode })
    if (result.ok) {
      // 马上跳走时页眉收不到已登录的答复，在这里记
      tieVisitLang()
      // 按钮保持进行中：页面马上离开，或者换成确认页
      if (result.value.status === 'active') onSignedIn()
      else onTermsRequired()
      return
    }
    busy.current = false
    setPending(false)
    // 说的是改之前的邮箱或密码：不提示，也不抢焦点
    if (edit !== edits.current) return
    if (result.mfaRequired) {
      setCodeStep(true)
      // 第一次只是要验证码，不算出错
      if (sentCode === undefined) return
    }
    setFailure(result.message ?? t.serviceUnavailable)
    setFailures((n) => n + 1)
  }

  return (
    // noValidate：用本页自己的提示，不用浏览器的气泡
    <form
      ref={formElement}
      noValidate
      className={form.form}
      onSubmit={(event) => void submit(event)}
    >
      <TextField
        id="email"
        label={t.email}
        type="email"
        autoComplete="email"
        value={email}
        onChange={(value) => {
          setEmail(value)
          leaveCodeStep()
          setErrors({ ...errors, email: undefined })
        }}
        error={errors.email && t[errors.email]}
        errorKey={submits}
      />
      <PasswordField
        id="password"
        label={t.password}
        autoComplete="current-password"
        value={password}
        onChange={(value) => {
          setPassword(value)
          leaveCodeStep()
          setErrors({ ...errors, password: undefined })
        }}
        error={errors.password && t[errors.password]}
        errorKey={submits}
      />
      {codeStep && (
        <div>
          <OneTimeCodeField
            id="code"
            value={code}
            onChange={(value) => {
              setCode(value)
              setErrors({ ...errors, code: undefined })
            }}
            error={errors.code && t[errors.code]}
            errorKey={submits}
          />
          {/* 只在登录页：账号页的关闭步骤共用验证码框，不带这句 */}
          <p className={styles.help}>
            {beforeEmail}
            <a href={`mailto:${SUPPORT_EMAIL}`} className={styles.helpLink}>
              {SUPPORT_EMAIL}
            </a>
            {afterEmail}
          </p>
        </div>
      )}
      <div ref={actions} className={form.actions}>
        {failure && <FormAlert tone="danger">{failure}</FormAlert>}
        <button type="submit" className={form.primaryButton} aria-disabled={pending || undefined}>
          {pending ? t.signingIn : t.signIn}
        </button>
      </div>
    </form>
  )
}
