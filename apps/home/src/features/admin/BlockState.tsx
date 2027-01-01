import form from '../../components/form/form.module.css'
import styles from './admin.module.css'
import { text } from './text'

/** 一个站这次没给数：说明是哪种情况，读不出来的可以重试。name 有值时写在前面 */
export function BlockState({
  name,
  status,
  onRetry,
}: {
  name?: string
  status: 'not_ready' | 'unavailable'
  onRetry?: () => void
}) {
  const message = status === 'not_ready' ? text.notReady : text.unavailable
  return (
    <div className={styles.state}>
      <p className={styles.what}>{name ? `${name}：${message}` : message}</p>
      {status === 'unavailable' && onRetry && (
        <button
          type="button"
          className={`${form.secondaryButton} ${styles.action}`}
          onClick={onRetry}
        >
          {text.retry}
        </button>
      )}
    </div>
  )
}
