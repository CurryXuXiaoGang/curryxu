import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Delayed } from '../../components/Delayed'
import { FormAlert } from '../../components/form/FormAlert'
import form from '../../components/form/form.module.css'
import { useViewFocus } from '../../components/useViewFocus'
import type { AuthApi, Failure, Result, TotpSetup, TotpStatus } from '../../lib/auth-api'
import { useI18n, type MessageKey } from '../../lib/i18n'
import { navigate } from '../../lib/navigate'
import { TwoStepForm, type Problem } from './TwoStepForm'
import { QrCode, RecoveryCodes, SecretKey } from './TwoStepSecrets'
import styles from './TwoStepPanel.module.css'

/** 剩这么多个及以下时提示重新生成 */
const LOW = 2

type Step =
  | { name: 'loading' | 'failed' | 'status' | 'password' | 'disable' | 'regenerate' }
  | { name: 'setup'; setup: TotpSetup }
  | { name: 'codes'; codes: string[] }

/** 没有收到明确的回复：服务端可能已经做了 */
const isUnclear = ({ status }: Failure) => status === null || status < 400 || status >= 500

/**
 * 账号页里两步验证的一块。不带外层卡片，由页面决定放在哪里。
 * 密钥和恢复码只在这里的 state；从后退缓存回来时账号页整页重来，它们跟着丢掉。
 */
export function TwoStepPanel({
  api,
  loginHref,
  disabled,
  onHoldChange,
}: {
  api: AuthApi
  loginHref: string
  /** 页面正在退出或注销 */
  disabled: boolean
  /** true：恢复码正在生成或还没确认保存，这时离开就再也看不到了 */
  onHoldChange(hold: boolean): void
}) {
  const { t } = useI18n()
  const [step, setStep] = useState<Step>({ name: 'loading' })
  const [status, setStatus] = useState<TotpStatus>({ enabled: false, recoveryCodesLeft: 0 })
  /** 恢复码可能没拿到：一直提示，直到换了一组或关闭 */
  const [notice, setNotice] = useState<MessageKey | null>(null)
  /** 恢复码正在生成或还没确认保存 */
  const [held, setHeld] = useState(false)
  /** 操作结果不明，状态也没查到：status 不能再当真，回到状态画面前要重新查 */
  const stale = useRef(false)
  /** beforeunload 的监听看这个：跳去登录页时要当场失效，等不到 held 重新渲染 */
  const confirmLeave = useRef(false)
  const warningId = useId()
  const [heading, expectChange] = useViewFocus(step.name === 'loading' ? null : step.name)

  // 从后退缓存回来后这一块已经换掉，迟到的 401 不能再把页面带走
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const goToLogin = useCallback(() => {
    if (!mounted.current) return
    confirmLeave.current = false
    navigate.replace(loginHref)
  }, [loginHref])

  // iPhone 没有这个确认，所以账号页同时停用退出、注销和修改密码
  useEffect(() => {
    if (!held) return
    const confirmLeaving = (event: BeforeUnloadEvent) => {
      if (confirmLeave.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', confirmLeaving)
    return () => window.removeEventListener('beforeunload', confirmLeaving)
  }, [held])

  function hold(value: boolean) {
    confirmLeave.current = value
    setHeld(value)
    onHoldChange(value)
  }

  const showLoaded = useCallback(
    (result: Result<TotpStatus>) => {
      if (result.ok) {
        stale.current = false
        setStatus(result.value)
        setStep({ name: 'status' })
      } else if (result.status === 401) {
        goToLogin()
      } else {
        setStep({ name: 'failed' })
      }
    },
    [goToLogin],
  )

  // 只查一次：切换语言会换 api、重跑这里
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    void api.totpStatus().then(showLoaded)
  }, [api, showLoaded])

  function go(next: Step) {
    expectChange()
    setStep(next)
  }

  function reload() {
    go({ name: 'loading' })
    void api.totpStatus().then(showLoaded)
  }

  function showStatus(next: TotpStatus, nextNotice: MessageKey | null = null) {
    stale.current = false
    setStatus(next)
    setNotice(nextNotice)
    go({ name: 'status' })
  }

  /** 失败后：会话失效就去登录；结果不明或状态对不上（409）时重新查，已经是想要的状态就不算失败 */
  async function settle(
    failure: Failure,
    wanted: boolean,
    wantedNotice?: MessageKey,
  ): Promise<Problem> {
    let expired = failure.status === 401
    if (isUnclear(failure) || failure.status === 409) {
      const result = await api.totpStatus()
      if (result.ok) {
        if (result.value.enabled === wanted) {
          showStatus(result.value, wantedNotice)
          return null
        }
        stale.current = false
        setStatus(result.value)
      } else {
        expired = result.status === 401
        stale.current = true
        // 重新查到已开启时要显示；没开启时不显示
        if (wantedNotice) setNotice(wantedNotice)
      }
    }
    if (!expired) return failure
    goToLogin()
    return null
  }

  async function setup(password: string): Promise<Problem> {
    const result = await api.totpSetup(password)
    if (!result.ok) return settle(result, true, 'totpCodesMissing')
    go({ name: 'setup', setup: result.value })
    return null
  }

  async function enable(code: string): Promise<Problem> {
    hold(true)
    const result = await api.totpEnable(code)
    if (result.ok) {
      go({ name: 'codes', codes: result.value.recoveryCodes })
      return null
    }
    const problem = await settle(result, true, 'totpCodesMissing')
    hold(false)
    return problem
  }

  async function disable(password: string, code: string): Promise<Problem> {
    const result = await api.totpDisable(password, code)
    if (!result.ok) return settle(result, false)
    showStatus({ enabled: false, recoveryCodesLeft: 0 })
    return null
  }

  async function regenerate(password: string, code: string): Promise<Problem> {
    hold(true)
    const result = await api.totpRegenerate(password, code)
    if (result.ok) {
      go({ name: 'codes', codes: result.value.recoveryCodes })
      return null
    }
    const problem = await settle(result, false)
    hold(false)
    // 从状态看不出换没换成
    if (problem === null || !isUnclear(result)) return problem
    setNotice('totpRegenerateUnclear')
    return 'totpRegenerateUnclear'
  }

  function saved(codes: string[]) {
    hold(false)
    showStatus({ enabled: true, recoveryCodesLeft: codes.length })
  }

  const cancel = () => (stale.current ? reload() : go({ name: 'status' }))
  const open = (name: 'password' | 'disable' | 'regenerate') => () => {
    if (!disabled) go({ name })
  }

  let title: ReactNode = t.totpTitle
  let content: ReactNode
  switch (step.name) {
    case 'loading':
      content = (
        <Delayed>
          <p role="status" className={styles.text}>
            {t.totpChecking}
          </p>
        </Delayed>
      )
      break
    case 'failed':
      content = (
        <div className={form.actions}>
          <FormAlert tone="danger">{t.totpStatusFailed}</FormAlert>
          <button type="button" className={form.secondaryButton} onClick={reload}>
            {t.retry}
          </button>
        </div>
      )
      break
    case 'status': {
      const { enabled } = status
      const left = String(status.recoveryCodesLeft)
      const low = enabled && status.recoveryCodesLeft <= LOW
      const warning = enabled && notice ? t[notice] : low && t.totpCodesLow.replace('{count}', left)
      const entry = (name: 'password' | 'disable' | 'regenerate', label: string) => (
        <button
          type="button"
          className={name === 'password' ? form.primaryButton : form.secondaryButton}
          aria-disabled={disabled || undefined}
          onClick={open(name)}
        >
          {label}
        </button>
      )
      return (
        <div key="status" className={styles.panel}>
          <div className={styles.row}>
            <div className={styles.summary}>
              {/* 焦点移到标题时，读屏连同下面的提示一起念 */}
              <h2
                ref={heading}
                tabIndex={-1}
                className={styles.name}
                aria-describedby={warning ? warningId : undefined}
              >
                {t.totpTitle}{' '}
                <span className={`${styles.tag} ${enabled ? styles.on : styles.off}`}>
                  {enabled ? t.totpOn : t.totpOff}
                </span>
              </h2>
              <p className={styles.text}>
                {enabled ? t.totpOnHint.replace('{count}', left) : t.totpOffHint}
              </p>
            </div>
            <div className={styles.entries}>
              {enabled ? (
                <>
                  {entry('regenerate', t.totpRegenerate)}
                  {entry('disable', t.totpTurnOff)}
                </>
              ) : (
                entry('password', t.totpTurnOn)
              )}
            </div>
          </div>
          {warning && (
            <FormAlert id={warningId} tone="info" live={false}>
              {warning}
            </FormAlert>
          )}
        </div>
      )
    }
    case 'password':
      title = t.totpPasswordTitle
      content = (
        <>
          <p className={styles.text}>{t.totpPasswordHint}</p>
          <p className={styles.text}>{t.totpOldApp}</p>
          <TwoStepForm
            password
            submitLabel={t.totpNext}
            disabled={disabled}
            onSubmit={({ password }) => setup(password)}
            onCancel={cancel}
          />
        </>
      )
      break
    case 'setup':
      title = t.totpSetupTitle
      content = (
        <>
          <p className={styles.text}>{t.totpSetupHint}</p>
          <SecretKey {...step.setup} />
          <TwoStepForm
            code="totp"
            submitLabel={t.totpTurnOn}
            disabled={disabled}
            onSubmit={({ code }) => enable(code)}
            onCancel={cancel}
          />
          <QrCode text={step.setup.otpauthUri} />
        </>
      )
      break
    case 'disable':
      title = t.totpTurnOff
      content = (
        <>
          <p className={styles.text}>{t.totpDisableHint}</p>
          <TwoStepForm
            password
            code="any"
            submitLabel={t.totpTurnOff}
            disabled={disabled}
            onSubmit={({ password, code }) => disable(password, code)}
            onCancel={cancel}
          />
        </>
      )
      break
    case 'regenerate':
      title = t.totpRegenerate
      content = (
        <>
          <p className={styles.text}>{t.totpRegenerateHint}</p>
          <TwoStepForm
            password
            code="totp"
            submitLabel={t.totpRegenerate}
            disabled={disabled}
            onSubmit={({ password, code }) => regenerate(password, code)}
            onCancel={cancel}
          />
        </>
      )
      break
    case 'codes': {
      const { codes } = step
      title = t.totpCodesTitle
      content = (
        <>
          <p className={styles.text}>{t.totpCodesHint}</p>
          <RecoveryCodes codes={codes} onSaved={() => saved(codes)} />
        </>
      )
    }
  }

  return (
    // key：每一步都是新节点，上一步填的内容和焦点不会留下来
    <div key={step.name} className={styles.panel}>
      <h2 ref={heading} tabIndex={-1} className={styles.name}>
        {title}
      </h2>
      {content}
    </div>
  )
}
