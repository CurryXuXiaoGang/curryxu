import type { ReactNode } from 'react'
import { useHref, useLinkClickHandler, useSearchParams } from 'react-router'
import { useI18n } from '../../lib/i18n'
import { content } from './content'
import styles from './NewsPage.module.css'

/** 翻页的一端。没有目标时仍是同一个节点：键盘用户翻到头，焦点不会丢 */
function PagerLink({ date, children }: { date?: string; children: ReactNode }) {
  const to = `?date=${date ?? ''}`
  const href = useHref(to)
  const follow = useLinkClickHandler(to)
  return (
    <a
      className={styles.step}
      href={date ? href : undefined}
      onClick={date ? follow : undefined}
      // 不可用的一端没有 href，不是链接；aria-disabled 要有角色才算数
      role={date ? undefined : 'link'}
      aria-disabled={date ? undefined : true}
      tabIndex={date ? undefined : -1}
    >
      {children}
    </a>
  )
}

/** dates 从新到旧；current 必须是其中一个 */
export function DateBar({ dates, current }: { dates: string[]; current: string }) {
  const text = content[useI18n().lang]
  const [, setParams] = useSearchParams()
  const at = dates.indexOf(current)
  return (
    <div className={styles.bar}>
      {/* 翻页后只播报日期，不把整篇正文念一遍 */}
      <time className={styles.date} dateTime={current} aria-live="polite">
        {current}
      </time>
      <div className={styles.pager}>
        <PagerLink date={dates[at + 1]}>
          <span aria-hidden="true">← </span>
          {text.previous}
        </PagerLink>
        <PagerLink date={dates[at - 1]}>
          {text.next}
          <span aria-hidden="true"> →</span>
        </PagerLink>
        <label className={styles.past}>
          {text.pastIssues}
          <select
            className={styles.select}
            value={current}
            onChange={(event) => setParams({ date: event.target.value })}
          >
            {dates.map((date) => (
              <option key={date}>{date}</option>
            ))}
          </select>
        </label>
      </div>
    </div>
  )
}
