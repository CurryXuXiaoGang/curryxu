import { useRef, useState } from 'react'
import { FormAlert } from '../../components/form/FormAlert'
import form from '../../components/form/form.module.css'
import { useRevealOnChange } from '../../components/useRevealOnChange'
import type { AuthApi, User } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { navigate } from '../../lib/navigate'
import { DeleteAccountPanel } from './DeleteAccountPanel'
import { TwoStepPanel } from './TwoStepPanel'
import styles from './account.module.css'

export function AccountPanel({
  api,
  user,
  loginHref,
}: {
  api: AuthApi
  user: User
  loginHref: string
}) {
  const { t } = useI18n()
  const [pending, setPending] = useState<'signOut' | 'delete' | null>(null)
  // 恢复码正在生成或还没确认保存：离开就再也看不到，退出、注销和修改密码都停用
  const [codesUnsaved, setCodesUnsaved] = useState(false)
  const [signOutFailed, setSignOutFailed] = useState(false)
  // 同样的提示再次出现也要再滚动一次
  const [signOutFailures, setSignOutFailures] = useState(0)
  // state 要等重新渲染才生效，挡不住连点；退出和注销共用
  const busy = useRef(false)
  const signOutActions = useRef<HTMLDivElement>(null)
  useRevealOnChange(signOutActions, signOutFailures)

  /** 一次只做一件事。成功后保持进行中：页面马上离开 */
  async function run(action: 'signOut' | 'delete', request: () => Promise<boolean>) {
    if (busy.current) return
    busy.current = true
    setPending(action)
    setSignOutFailed(false)
    if (await request()) return
    busy.current = false
    setPending(null)
  }

  const signOut = () =>
    run('signOut', async () => {
      const { ok } = await api.logout()
      if (ok) {
        navigate.replace('/')
      } else {
        setSignOutFailed(true)
        setSignOutFailures((n) => n + 1)
      }
      return ok
    })

  const locked = pending !== null || codesUnsaved

  return (
    <>
      <div className={styles.card}>
        <p className={styles.name}>{user.nickname || user.email}</p>
        <a
          href="/forgot-password"
          aria-disabled={codesUnsaved || undefined}
          className={styles.row}
          onClick={(event) => {
            // 点按和回车都走这里
            if (codesUnsaved) event.preventDefault()
          }}
        >
          {t.changePassword}
        </a>
        <TwoStepPanel
          api={api}
          loginHref={loginHref}
          disabled={pending !== null}
          onHoldChange={setCodesUnsaved}
        />
        <div ref={signOutActions} className={form.actions}>
          {signOutFailed && <FormAlert tone="danger">{t.signOutFailed}</FormAlert>}
          <button
            type="button"
            className={form.secondaryButton}
            aria-disabled={locked || undefined}
            onClick={() => {
              if (!locked) void signOut()
            }}
          >
            {pending === 'signOut' ? t.signingOut : t.signOut}
          </button>
        </div>
      </div>
      <DeleteAccountPanel
        api={api}
        loginHref={loginHref}
        disabled={locked}
        deleting={pending === 'delete'}
        run={(request) => run('delete', request)}
      />
    </>
  )
}
