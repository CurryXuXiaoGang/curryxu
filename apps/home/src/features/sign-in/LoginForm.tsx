import { useRef, useState, type FormEvent } from 'react'
import { FormAlert } from '../../components/form/FormAlert'
import { PasswordField } from '../../components/form/PasswordField'
import { TextField } from '../../components/form/TextField'
import form from '../../components/form/form.module.css'
import { useRevealOnChange } from '../../components/useRevealOnChange'
import type { AuthApi } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { useLangBound } from '../../lib/i18n/useLangBound'
import { navigate } from '../../lib/navigate'
import { validateLogin } from './validation'

export function LoginForm({
  api,
  destination,
  onTermsRequired,
}: {
  api: AuthApi
  destination: string
  onTermsRequired(): void
}) {
  const { t } = useI18n()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<ReturnType<typeof validateLogin>>({})
  // 提交次数，给字段错误换节点用
  const [submits, setSubmits] = useState(0)
  const [failure, setFailure] = useLangBound<string>()
  const [failures, setFailures] = useState(0)
  const [pending, setPending] = useState(false)
  // state 要等重新渲染才生效，挡不住连点
  const busy = useRef(false)
  const actions = useRef<HTMLDivElement>(null)
  useRevealOnChange(actions, failures)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    const invalid = validateLogin({ email, password })
    setErrors(invalid)
    setSubmits((n) => n + 1)
    setFailure(null)
    const first = invalid.email ? 'email' : invalid.password ? 'password' : null
    if (first) {
      event.currentTarget.querySelector<HTMLInputElement>(`[name=${first}]`)?.focus()
      return
    }

    busy.current = true
    setPending(true)
    const result = await api.login({ email: email.trim(), password })
    if (result.ok) {
      // 按钮保持进行中：页面马上离开，或者换成确认页
      if (result.value.status === 'active') navigate.replace(destination)
      else onTermsRequired()
      return
    }
    busy.current = false
    setPending(false)
    setFailure(result.message ?? t.serviceUnavailable)
    setFailures((n) => n + 1)
  }

  return (
    // noValidate：用本页自己的提示，不用浏览器的气泡
    <form noValidate className={form.form} onSubmit={(event) => void submit(event)}>
      <TextField
        id="email"
        label={t.email}
        type="email"
        autoComplete="email"
        value={email}
        onChange={(value) => {
          setEmail(value)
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
          setErrors({ ...errors, password: undefined })
        }}
        error={errors.password && t[errors.password]}
        errorKey={submits}
      />
      <div ref={actions} className={form.actions}>
        {failure && <FormAlert tone="danger">{failure}</FormAlert>}
        <button type="submit" className={form.primaryButton} aria-disabled={pending || undefined}>
          {pending ? t.signingIn : t.signIn}
        </button>
      </div>
    </form>
  )
}
