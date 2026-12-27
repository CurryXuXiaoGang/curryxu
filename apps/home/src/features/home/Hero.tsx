import type { ReactNode } from 'react'
import form from '../../components/form/form.module.css'
import { origins } from '../../lib/config/origins'
import { useI18n } from '../../lib/i18n'
import { content } from './content'
import styles from './HomePage.module.css'
import portrait from './portrait.jpg'
import { yearsSince } from './years'

/** children 放在照片上方（账号已注销提示） */
export function Hero({ children }: { children?: ReactNode }) {
  const { lang, t } = useI18n()
  const text = content[lang]
  return (
    <div className={`container ${styles.hero}`}>
      {children}
      <img className={styles.portrait} src={portrait} alt="Curry" width="208" height="208" />
      <h1 className={styles.title}>{text.hello}</h1>
      <p className={styles.role}>{text.role}</p>
      <p className={styles.bio}>{text.bio.replace('{years}', String(yearsSince(new Date())))}</p>
      <div className={styles.actions}>
        <a className={`${form.primaryButton} ${styles.button}`} href="#about">
          {text.more}
        </a>
        <a className={`${form.secondaryButton} ${styles.button}`} href={origins.secretary}>
          {t.secretary}
        </a>
      </div>
    </div>
  )
}
