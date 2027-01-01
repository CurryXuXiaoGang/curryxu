import { useCallback, useEffect, useState } from 'react'
import form from '../../components/form/form.module.css'
import { Delayed } from '../../components/Delayed'
import type { Result } from '../../lib/admin-api/client'
import type { Overview } from '../../lib/admin-api/types'
import styles from './admin.module.css'
import { BlockState } from './BlockState'
import { BarList } from './charts/BarList'
import { HeatMap } from './charts/HeatMap'
import { LineChart } from './charts/LineChart'
import { text } from './text'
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

function Report({ data, onRetry }: { data: Overview; onRetry: () => void }) {
  const { from, secretary, blog } = data
  const sites = [
    { name: text.secretary, status: secretary.status },
    { name: text.blog, status: blog.status },
  ]
  const retryAt = sites.find((site) => site.status === 'unavailable')?.name

  return (
    <>
      {sites.map(
        (site) =>
          site.status !== 'ok' && (
            <BlockState
              key={site.name}
              name={site.name}
              status={site.status}
              onRetry={site.name === retryAt ? onRetry : undefined}
            />
          ),
      )}
      <dl className={styles.kpis}>
        {kpis(data).map(({ name, value, note }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd className={typeof value === 'number' || /\d/.test(value) ? styles.number : ''}>
              {value}
            </dd>
            {note && <dd>{note}</dd>}
          </div>
        ))}
      </dl>
      <div className={styles.charts}>
        {secretary.status === 'ok' && (
          <LineChart
            title={text.dailyUsers}
            points={secretary.daily.map(({ date, users }) => ({ date, value: users }))}
            unit="人"
            empty={text.noDays}
          />
        )}
        {blog.status === 'ok' && (
          <LineChart
            title={text.dailyViews}
            points={blog.daily.map(({ date, views }) => ({ date, value: views }))}
            unit="次"
            empty={text.noDays}
            note={blog.since && blog.since > from ? text.startedOn(blog.since) : undefined}
          />
        )}
        {secretary.status === 'ok' && (
          <BarList
            title={text.topActions}
            note={text.appOnly}
            rows={secretary.actions.map(({ label, users }) => ({ label, value: users }))}
            unit="人"
            empty={text.noActions}
          />
        )}
        {blog.status === 'ok' && (
          <BarList
            title={text.topPosts}
            rows={blog.topPosts.map(({ title, views }) => ({ label: title, value: views }))}
            unit="次"
            empty={text.noTopPosts}
          />
        )}
        {secretary.status === 'ok' && (
          <div className={styles.heatCell}>
            <HeatMap title={text.hours} cells={secretary.hours} empty={text.noActions} />
          </div>
        )}
      </div>
    </>
  )
}

export function OverviewView({
  load,
  onLost,
}: {
  load: (days: number) => Promise<Result<Overview>>
  onLost: (kind: 'not_found' | 'mfa_required') => void
}) {
  const [days, setDays] = useState(30)
  const query = useCallback(() => load(days), [load, days])
  const [result, reload] = useAdminQuery(query)

  useEffect(() => {
    if (result?.kind === 'not_found' || result?.kind === 'mfa_required') onLost(result.kind)
  }, [result, onLost])

  return (
    <>
      <div className={styles.ranges} role="group" aria-label={text.range}>
        {RANGES.map((n) => (
          <button key={n} type="button" aria-pressed={n === days} onClick={() => setDays(n)}>
            {text.recent(n)}
          </button>
        ))}
      </div>
      {!result && (
        <Delayed>
          <p role="status">{text.loading}</p>
        </Delayed>
      )}
      {result?.kind === 'unreachable' && (
        <div className={styles.intro}>
          <p>{text.unreachable}</p>
          <button type="button" className={form.secondaryButton} onClick={reload}>
            {text.retry}
          </button>
        </div>
      )}
      {result?.kind === 'ok' && <Report data={result.data} onRetry={reload} />}
    </>
  )
}
