import { useRef, useState } from 'react'
import { FormAlert } from '../../components/form/FormAlert'
import form from '../../components/form/form.module.css'
import { useRevealOnChange } from '../../components/useRevealOnChange'
import type { AuthApi, User } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { navigate } from '../../lib/navigate'
import { AgreementSection } from './AgreementSection'
import { DeleteAccountPanel } from './DeleteAccountPanel'
import { leaveGuard } from './leaveGuard'
import { NicknameEditor } from './NicknameEditor'
import { ProfileCard } from './ProfileCard'
import { SecuritySection } from './SecuritySection'
import { SiteLinks } from './SiteLinks'
import { TwoStepPanel } from './TwoStepPanel'
import styles from './account.module.css'

export function AccountPanel({
  api,
  user,
  status,
  totpEnabled,
  owner,
  loginHref,
}: {
  api: AuthApi
  user: User
  status: 'active' | 'terms_required'
  /** undefined：登录服务还不支持两步验证 */
  totpEnabled?: boolean
  /** 站点所有者：多一个进后台的按钮 */
  owner?: boolean
  loginHref: string
}) {
  const { t, forgetAccount } = useI18n()
  // 改昵称成功后名片和头像跟着换，不重查整页
  const [profile, setProfile] = useState(user)
  const [pending, setPending] = useState<'signOut' | 'delete' | null>(null)
  // 恢复码正在生成或还没确认保存：离开就再也看不到，账号内容里会离开本页的和改昵称都停用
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
        // 现在就忘掉：等主页的会话答复会先闪一下账号语言
        forgetAccount()
        navigate.replace('/')
      } else {
        setSignOutFailed(true)
        setSignOutFailures((n) => n + 1)
      }
      return ok
    })

  const locked = pending !== null || codesUnsaved

  return (
    <div className={styles.columns}>
      {status === 'terms_required' && (
        <div className={styles.notice}>
          <FormAlert tone="info" live={false}>
            {t.termsNotice}
          </FormAlert>
          {/* 次要样式：本页的主要按钮只有两步验证「开启」 */}
          <a href={loginHref} className={form.secondaryButton} {...leaveGuard(codesUnsaved)}>
            {t.termsReview}
          </a>
        </div>
      )}
      <ProfileCard user={profile}>
        {/* 没同意当前协议时登录服务不让改昵称 */}
        {status === 'active' && profile.nicknameRev !== undefined && (
          <NicknameEditor
            api={api}
            user={profile}
            loginHref={loginHref}
            held={locked}
            codesUnsaved={codesUnsaved}
            leaving={pending !== null}
            onSaved={(next) => setProfile({ ...profile, ...next })}
          />
        )}
        <div ref={signOutActions} className={`${form.actions} ${styles.signOut}`}>
          {owner && (
            <a href="/admin" className={form.secondaryButton} {...leaveGuard(codesUnsaved)}>
              {t.admin}
            </a>
          )}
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
      </ProfileCard>
      <div className={styles.main}>
        <SiteLinks disabled={codesUnsaved} />
        <SecuritySection user={profile} codesUnsaved={codesUnsaved}>
          {totpEnabled !== undefined && (
            <TwoStepPanel
              api={api}
              loginHref={loginHref}
              disabled={pending !== null}
              onHoldChange={setCodesUnsaved}
            />
          )}
        </SecuritySection>
        <AgreementSection user={profile} status={status} codesUnsaved={codesUnsaved}>
          <DeleteAccountPanel
            api={api}
            loginHref={loginHref}
            disabled={locked}
            deleting={pending === 'delete'}
            run={(request) => run('delete', request)}
          />
        </AgreementSection>
      </div>
    </div>
  )
}
