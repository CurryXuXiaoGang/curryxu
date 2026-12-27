import { useLocation } from 'react-router'
import { FormAlert } from '../../components/form/FormAlert'
import { useI18n } from '../../lib/i18n'
import styles from './HomePage.module.css'

export function AccountDeletedNotice() {
  const { search } = useLocation()
  const { t } = useI18n()
  if (new URLSearchParams(search).get('notice') !== 'account-deleted') return null
  return (
    <div className={styles.notice}>
      <FormAlert tone="success">{t.accountDeleted}</FormAlert>
    </div>
  )
}
