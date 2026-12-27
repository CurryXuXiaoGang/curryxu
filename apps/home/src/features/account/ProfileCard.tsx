import type { ReactNode } from 'react'
import type { User } from '../../lib/auth-api'
import { useI18n } from '../../lib/i18n'
import { avatarText, formatDay } from './profile'
import styles from './account.module.css'

/** 名片。children 放在底部（退出登录） */
export function ProfileCard({ user, children }: { user: User; children?: ReactNode }) {
  const { t } = useI18n()
  return (
    <div className={`${styles.card} ${styles.profile}`}>
      {/* 只是装饰：昵称紧接着就念 */}
      <span className={styles.avatar} aria-hidden="true">
        {avatarText(user.nickname, user.email)}
      </span>
      <div>
        <h2 className={styles.name}>{user.nickname || t.noNickname}</h2>
        <p className={styles.email}>{user.email}</p>
        {user.createdAt && (
          <p className={styles.joined}>{t.joinedOn.replace('{date}', formatDay(user.createdAt))}</p>
        )}
      </div>
      {children}
    </div>
  )
}
