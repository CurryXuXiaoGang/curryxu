import { useState } from 'react'
import { useLocation } from 'react-router'
import { FormAlert } from '../../components/form/FormAlert'
import { detectMessages, htmlLang } from '../../lib/i18n'
import styles from './HomePage.module.css'

/** 主页固定中文，只有这一条跟随浏览器语言 */
export function AccountDeletedNotice() {
  const { search } = useLocation()
  const [{ lang, t }] = useState(detectMessages)
  if (new URLSearchParams(search).get('notice') !== 'account-deleted') return null
  return (
    <div lang={htmlLang(lang)} className={styles.notice}>
      <FormAlert tone="success">{t.accountDeleted}</FormAlert>
    </div>
  )
}
