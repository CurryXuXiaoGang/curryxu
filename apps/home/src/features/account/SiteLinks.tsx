import type { ReactNode } from 'react'
import icon from '../../components/app-icon.png'
import { origins } from '../../lib/config/origins'
import { useI18n } from '../../lib/i18n'
import { avatarText } from './profile'
import styles from './account.module.css'

/** 能去的站。disabled：离开这一页会丢掉还没保存的恢复码 */
export function SiteLinks({ disabled }: { disabled: boolean }) {
  const { t } = useI18n()
  return (
    <div className={styles.tiles}>
      <SiteTile
        href={origins.secretary}
        icon={<img className={styles.tileIcon} src={icon} alt="" width="44" height="44" />}
        title={t.secretary}
        description={t.secretaryTagline}
        disabled={disabled}
      />
      <SiteTile
        href={origins.blog}
        icon={
          <span className={styles.tileIcon} aria-hidden="true">
            {avatarText(t.blog, '')}
          </span>
        }
        title={t.blog}
        description={t.blogTagline}
        disabled={disabled}
      />
    </div>
  )
}

function SiteTile({
  href,
  icon,
  title,
  description,
  disabled,
}: {
  href: string
  icon: ReactNode
  title: string
  description: string
  disabled: boolean
}) {
  return (
    <a
      href={href}
      className={styles.tile}
      aria-disabled={disabled || undefined}
      onClick={(event) => {
        // 点按和回车都走这里
        if (disabled) event.preventDefault()
      }}
    >
      {icon}
      <span>
        <span className={styles.tileTitle}>{title}</span>
        <span className={styles.tileText}>{description}</span>
      </span>
    </a>
  )
}
