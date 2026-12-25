import { useLayoutEffect, useMemo, useRef } from 'react'
import { useI18n } from '../../lib/i18n'
import styles from './legal.module.css'
import { sanitizeLegalHtml } from './sanitize'

export function LegalBody({ html, lang, title }: { html: string; lang: string; title: string }) {
  const { t } = useI18n()
  const ref = useRef<HTMLDivElement>(null)
  const safe = useMemo(() => sanitizeLegalHtml(html, title), [html, title])

  // 只用键盘也要能横向滚动宽表格；每次渲染后补，React 可能重写过正文
  useLayoutEffect(() => {
    const scrollers = ref.current?.querySelectorAll<HTMLElement>('[data-table-scroll]') ?? []
    for (const [index, scroller] of [...scrollers].entries()) {
      scroller.tabIndex = 0
      scroller.setAttribute('role', 'region')
      scroller.setAttribute('aria-label', `${t.legalTable} ${index + 1}`)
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
