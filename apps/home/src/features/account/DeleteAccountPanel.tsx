import { useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { FormAlert } from '../../components/form/FormAlert'
import form from '../../components/form/form.module.css'
import { useRevealOnChange } from '../../components/useRevealOnChange'
import type { AuthApi } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { storeAccountLang } from '../../lib/i18n/detect'
import { navigate } from '../../lib/navigate'
import styles from './account.module.css'

type Props = {
  api: AuthApi
  loginHref: string
  /** 退出或注销正在进行，或者恢复码还没保存 */
  disabled: boolean
  deleting: boolean
  /** 挡连点；request 返回 true 表示页面马上离开 */
  run(request: () => Promise<boolean>): Promise<void>
}

export function DeleteAccountPanel(props: Props) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const entry = useRef<HTMLButtonElement>(null)
  const noteId = useId()

  function cancel() {
    // 按钮要先回到页面上才能拿到焦点
    flushSync(() => setOpen(false))
    entry.current?.focus()
  }

  // 打开后收起入口：英文里入口和确认按钮同名
  if (open) return <DeleteConfirm {...props} onCancel={cancel} />
  return (
    <div className={`${styles.delete} ${styles.item}`}>
      <div className={styles.itemText}>
        <p className={styles.itemTitle}>{t.deleteAccount}</p>
        <p id={noteId} className={styles.explanation}>
          {t.deleteNote}
        </p>
      </div>
      <button
        ref={entry}
        type="button"
        className={`${form.secondaryButton} ${styles.itemAction} ${styles.dangerButton}`}
        aria-disabled={props.disabled || undefined}
        aria-describedby={noteId}
        onClick={() => {
          if (!props.disabled) setOpen(true)
        }}
      >
        {t.deleteAccount}
      </button>
    </div>
  )
}

function DeleteConfirm({
  api,
  loginHref,
  disabled,
  deleting,
  run,
  onCancel,
}: Props & { onCancel(): void }) {
  const { t } = useI18n()
  const [failed, setFailed] = useState(false)
  // 同样的提示再次出现也要再滚动一次
  const [failures, setFailures] = useState(0)
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const actions = useRef<HTMLDivElement>(null)
  useRevealOnChange(actions, failures)
  useEffect(() => {
    heading.current?.focus()
  }, [])

  const confirm = () =>
    run(async () => {
      setFailed(false)
      const result = await api.deleteAccount()
      if (result.ok) {
        storeAccountLang(null)
        navigate.replace('/?notice=account-deleted')
        return true
      }
      // 会话已在别处失效，再试也不会成功
      if (result.status === 401) {
        navigate.replace(loginHref)
        return true
      }
      setFailed(true)
      setFailures((n) => n + 1)
      return false
    })

  return (
    <section aria-labelledby={headingId} className={styles.delete}>
      <h3 id={headingId} ref={heading} tabIndex={-1} className={styles.heading}>
        {t.deleteConfirmTitle}
      </h3>
      <p className={styles.explanation}>{t.deleteConfirmBody}</p>
      <div ref={actions} className={form.actions}>
        {failed && <FormAlert tone="danger">{t.deleteFailed}</FormAlert>}
        <div className={styles.choices}>
          <button
            type="button"
            className={form.secondaryButton}
            aria-disabled={disabled || undefined}
            onClick={() => {
              if (!disabled) onCancel()
            }}
          >
            {t.cancel}
          </button>
          <button
            type="button"
            className={`${form.secondaryButton} ${styles.dangerButton}`}
            aria-disabled={disabled || undefined}
            onClick={() => {
              if (!disabled) void confirm()
            }}
          >
            {deleting ? t.deleting : t.deleteConfirm}
          </button>
        </div>
      </div>
    </section>
  )
}
