import { FormAlert } from '../components/form/FormAlert'
import form from '../components/form/form.module.css'
import { useI18n, type MessageKey } from '../lib/i18n'
import { navigate } from '../lib/navigate'
import styles from './RouteError.module.css'

type Props = { title: string; message: string; retry: string }

/** 页面渲染出错，或懒加载的脚本没下载下来。重试要整页刷新：下载失败的模块不会再取第二次 */
function RouteError({ title, message, retry }: Props) {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{title}</h1>
      <FormAlert tone="danger">{message}</FormAlert>
      <button type="button" className={form.secondaryButton} onClick={() => navigate.reload()}>
        {retry}
      </button>
    </div>
  )
}

/** 主页与下载页：正文不限宽，自己套 .container。主页没有页面名字，标题用站名 */
export function ShowcaseError({ title }: { title?: MessageKey }) {
  const { t } = useI18n()
  return (
    <div className={`container ${styles.showcase}`}>
      <RouteError
        title={title ? t[title] : 'curryxu'}
        message={t.serviceUnavailable}
        retry={t.retry}
      />
    </div>
  )
}

export function LocalizedError({ title, message }: { title: MessageKey; message: MessageKey }) {
  const { t } = useI18n()
  return <RouteError title={t[title]} message={t[message]} retry={t.retry} />
}
