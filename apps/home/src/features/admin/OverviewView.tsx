import { useCallback, useEffect, useState } from 'react'
import form from '../../components/form/form.module.css'
import { Delayed } from '../../components/Delayed'
import type { Result } from '../../lib/admin-api/client'
import type { Overview } from '../../lib/admin-api/types'
import styles from './admin.module.css'
import { BarList } from './charts/BarList'
import { HeatMap } from './charts/HeatMap'
import { LineChart } from './charts/LineChart'
import { text } from './text'
import { useViewFocus } from '../../components/useViewFocus'
import { useAdminQuery } from './useAdminQuery'

const RANGES = [7, 30, 90]
const DAY = 86_400_000

interface Kpi {
  name: string
  /** 没有这个数时写一句话，不写 0 */
  value: number | string
  note?: string
}

function kpis({ from, to, users, secretary, blog }: Overview): Kpi[] {
  // 用回复里的日期算天数：新范围还没到时，屏幕上仍是旧范围的数
  const days = (Date.parse(to) - Date.parse(from)) / DAY + 1
  const missing = (status: 'not_ready' | 'unavailable') =>
    status === 'not_ready' ? text.notReady : text.unavailable
  const all: Kpi[] = [
    { name: text.registeredUsers, value: users.total, note: text.newUsers(days, users.new) },
  ]

  if (secretary.status === 'ok') {
    const { kept, cohort } = secretary.retention7d
    all.push(
      {
        name: text.yesterday,
        value: secretary.activeYesterday,
        note: text.active7d(secretary.active7d),
      },
      {
        name: text.retention,
        value: cohort === 0 ? text.noNumber : `${kept} / ${cohort}`,
        note: text.cohort(days),
      },
    )
  } else {
    const value = missing(secretary.status)
    all.push({ name: text.yesterday, value }, { name: text.retention, value })
  }

  if (blog.status !== 'ok') {
    all.push({ name: text.reads, value: missing(blog.status) })
  } else if (blog.since === null || blog.daily.length === 0) {
    all.push({ name: text.reads, value: text.noNumber })
  } else {
    const note = blog.since > from ? text.countedFrom(blog.since) : text.lastDays(days)
    all.push({ name: text.reads, value: blog.views, note })
  }
  return all
}

interface Later {
  title: string
  message: string
  unavailable: boolean
}

/** 一个站没有数可画的图合成一张说明卡的内容；图都有数时是 null */
function secretaryLater(block: Overview['secretary']): Later | null {
  const title = text.secretaryUsage
  if (block.status !== 'ok') {
    const unavailable = block.status === 'unavailable'
    const message = unavailable ? text.chartsUnavailable : text.secretaryChartsLater
    return { title, message, unavailable }
  }
  const noActions = block.actions.length === 0
  const noHours = block.hours.length === 0
  const lines = [
    block.daily.length === 0 && `${text.noDays}。`,
    noActions && noHours && text.secretaryChartsNone,
    noActions && !noHours && text.chartNone('大家最常做什么'),
    noHours && !noActions && text.chartNone('大家几点在用'),
  ].filter(Boolean)
  return lines.length ? { title, message: lines.join(''), unavailable: false } : null
}

function blogLater(block: Overview['blog']): Later | null {
  const title = text.reads
  if (block.status !== 'ok') {
    const unavailable = block.status === 'unavailable'
    const message = unavailable ? text.chartsUnavailable : text.blogChartsLater
    return { title, message, unavailable }
  }
  const noDaily = block.daily.length === 0
  const noPosts = block.topPosts.length === 0
  let message: string
  if (noDaily && block.since) {
    message = text.blogStarted(block.since) + (noPosts ? text.blogNoPosts : '')
  } else if (noDaily) {
    message = noPosts ? text.blogNone : text.blogNoDaily
  } else if (noPosts) {
    message = text.blogNoPosts
  } else {
    return null
  }
  return { title, message, unavailable: false }
}

function Report({ data, onRetry }: { data: Overview; onRetry: () => void }) {
  const { from, secretary, blog } = data
  const later = [secretaryLater(secretary), blogLater(blog)].filter((card) => card !== null)
  // 两个都读不出来也只放一个重试
  const retryAt = later.find((card) => card.unavailable)

  return (
    <>
      <dl className={styles.kpis}>
        {kpis(data).map(({ name, value, note }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd
              className={
                typeof value === 'number' || /\d/.test(value) ? styles.number : styles.none
              }
            >
              {value}
            </dd>
            {note && <dd>{note}</dd>}
          </div>
        ))}
      </dl>
      {/* 换行排、行内伸长：缺哪张图都不会空出一列 */}
      <div className={styles.charts}>
        {secretary.status === 'ok' && secretary.daily.length > 0 && (
          <div className={styles.cell}>
            <LineChart
              title={text.dailyUsers}
              points={secretary.daily.map(({ date, users }) => ({ date, value: users }))}
              unit="人"
              empty={text.noDays}
            />
          </div>
        )}
        {blog.status === 'ok' && blog.daily.length > 0 && (
          <div className={styles.cell}>
            <LineChart
              title={text.dailyViews}
              points={blog.daily.map(({ date, views }) => ({ date, value: views }))}
              unit="次"
              empty={text.noDays}
              note={blog.since && blog.since > from ? text.startedOn(blog.since) : undefined}
            />
          </div>
        )}
        {secretary.status === 'ok' && secretary.actions.length > 0 && (
          <div className={styles.cell}>
            <BarList
              title={text.topActions}
              note={text.appOnly}
              rows={secretary.actions.map(({ label, users }) => ({ label, value: users }))}
              unit="人"
              empty={text.noActions}
            />
          </div>
        )}
        {blog.status === 'ok' && blog.topPosts.length > 0 && (
          <div className={styles.cell}>
            <BarList
              title={text.topPosts}
              rows={blog.topPosts.map(({ title, views }) => ({ label: title, value: views }))}
              unit="次"
              empty={text.noTopPosts}
            />
          </div>
        )}
        {later.map((card) => (
          <div key={card.title} className={styles.cell}>
            <section className={styles.later}>
              <h2 className={styles.cardTitle}>{card.title}</h2>
              <p>{card.message}</p>
              {card === retryAt && (
                <button
                  type="button"
                  className={`${form.secondaryButton} ${styles.action}`}
                  onClick={onRetry}
                >
                  {text.retry}
                  <span className={styles.srOnly}>（{card.title}）</span>
                </button>
              )}
            </section>
          </div>
        ))}
        {secretary.status === 'ok' && secretary.hours.length > 0 && (
          <div className={`${styles.cell} ${styles.wide}`}>
            <HeatMap title={text.hours} cells={secretary.hours} empty={text.noActions} />
          </div>
        )}
      </div>
    </>
  )
}

/** 总览下半段「使用情况」：统计慢或出错只影响这一段 */
export function OverviewView({
  load,
  onLost,
  version,
}: {
  load: (days: number) => Promise<Result<Overview>>
  onLost: (kind: 'not_found' | 'mfa_required') => void
  version: number
}) {
  const [days, setDays] = useState(30)
  const query = useCallback(() => load(days), [load, days])
  const [result, reload] = useAdminQuery(query, null, version)
  const view =
    result &&
    (result.kind === 'ok'
      ? `ok:${result.data.secretary.status}:${result.data.blog.status}`
      : result.kind)
  const [heading, expectChange] = useViewFocus(view)
  // 重试的按钮读到数以后就没了：焦点给这一段的标题
  const retry = () => {
    expectChange()
    reload()
  }

  useEffect(() => {
    if (result?.kind === 'not_found' || result?.kind === 'mfa_required') onLost(result.kind)
  }, [result, onLost])

  return (
    <div className={styles.usage}>
      <div className={styles.usageHead}>
        <h2 ref={heading} tabIndex={-1}>
          {text.usageTitle}
        </h2>
        <div className={styles.segment} role="group" aria-label={text.range}>
          {RANGES.map((n) => (
            <button key={n} type="button" aria-pressed={n === days} onClick={() => setDays(n)}>
              {text.recent(n)}
            </button>
          ))}
        </div>
      </div>
      {!result && (
        <Delayed>
          <p role="status">{text.loading}</p>
        </Delayed>
      )}
      {result?.kind === 'unreachable' && (
        <div className={styles.intro}>
          <p>{text.unreachable}</p>
          <button
            type="button"
            className={`${form.secondaryButton} ${styles.action}`}
            onClick={retry}
          >
            {text.retry}
            <span className={styles.srOnly}>（{text.usageTitle}）</span>
          </button>
        </div>
      )}
      {result?.kind === 'ok' && <Report data={result.data} onRetry={retry} />}
    </div>
  )
}
