import { useLayoutEffect, useMemo, useRef } from 'react'
import styles from './legal.module.css'
import { sanitizeLegalHtml } from './sanitize'

export function LegalBody({ html, lang }: { html: string; lang: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const safe = useMemo(() => sanitizeLegalHtml(html), [html])

  // 只用键盘也要能横向滚动宽表格；每次渲染后补，React 可能重写过正文
  useLayoutEffect(() => {
    for (const scroller of ref.current?.querySelectorAll<HTMLElement>('[data-table-scroll]') ??
      []) {
      scroller.tabIndex = 0
    }
  })

  return (
    <div
      ref={ref}
      lang={lang}
      className={styles.body}
      // eslint-disable-next-line react/no-danger -- 只放 sanitizeLegalHtml 的结果
      dangerouslySetInnerHTML={{ __html: safe }}
    />
  )
}
