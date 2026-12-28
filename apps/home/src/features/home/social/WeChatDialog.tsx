import { useEffect, useId, useRef } from 'react'
import { useI18n } from '../../../lib/i18n'
import styles from './social.module.css'

type Props = {
  title: string
  qr: string
  /** 二维码图片的替代文字 */
  alt: string
  /** 账号名字，写进说明里：用手机看网页的人扫不了自己的屏幕 */
  handle?: string
  open: boolean
  onClose: () => void
}

/** 引号和名字单独成一块：放得下就整体换到下一行，整行都放不下才在里面换行 */
function withName(sentence: string, name: string) {
  const [before, quoted, after] = sentence.split(/([「“]\{name\}[」”])/)
  return (
    <>
      {before}
      <span className={styles.hintName}>{quoted.replace('{name}', () => name)}</span>
      {after}
    </>
  )
}

/** 视频号与公众号的二维码弹窗。Esc 和焦点限制由原生 dialog 提供 */
export function WeChatDialog({ title, qr, alt, handle, open, onClose }: Props) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const hintId = useId()

  useEffect(() => {
    if (open) ref.current!.showModal()
  }, [open])

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={hintId}
      onClose={onClose}
    >
      <h3 id={titleId} className={styles.dialogTitle}>
        {title}
      </h3>
      {/* 打开时才请求图片 */}
      {open && <img className={styles.qr} src={qr} alt={alt} />}
      <p id={hintId} className={styles.hint}>
        {handle ? withName(t.wechatScanOrSearch, handle) : t.wechatScan}
      </p>
      <button type="button" className={styles.close} onClick={() => ref.current!.close()}>
        {t.close}
      </button>
    </dialog>
  )
}
