import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ChartCard } from './ChartCard'
import styles from './charts.module.css'
import { DataTable } from './DataTable'
import { niceMax, ticks } from './scale'

export interface Point {
  /** YYYY-MM-DD */
  date: string
  value: number
}

const day = (date: string) => date.slice(5)
const spoken = (date: string) => `${Number(date.slice(5, 7))} 月 ${Number(date.slice(8))} 日`

/** 一条按天的折线。线和格线在 SVG 里随框拉伸，文字放在外面不跟着缩放 */
export function LineChart({
  title,
  points,
  unit,
  empty,
  note,
}: {
  title: string
  points: Point[]
  unit: string
  empty: string
  note?: string
}) {
  const [picked, setPicked] = useState<number | null>(null)
  const last = points.length - 1

  if (points.length === 0) {
    return (
      <ChartCard title={title}>
        {note && <p className={styles.muted}>{note}</p>}
        <p className={styles.muted}>{empty}</p>
      </ChartCard>
    )
  }

  const top = niceMax(Math.max(...points.map((p) => p.value)))
  const x = (i: number) => (last === 0 ? 50 : (i * 100) / last)
  const y = (value: number) => 100 - (value * 100) / top
  const path = points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')
  // 换了范围后旧的下标可能超出
  const active = picked === null ? null : Math.min(picked, last)
  const marks = [...new Set([0, Math.round(last / 2), last])]

  const move = (event: KeyboardEvent) => {
    const from = active ?? last
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[event.key]
    if (to === undefined) return
    event.preventDefault()
    setPicked(Math.max(0, Math.min(last, to)))
  }

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    if (width === 0) return
    const ratio = Math.max(0, Math.min(1, (event.clientX - left) / width))
    setPicked(Math.round(ratio * last))
  }

  const dot = (i: number) => `M${x(i)} ${y(points[i].value)}h0`

  return (
    <ChartCard title={title}>
      {note && <p className={styles.muted}>{note}</p>}
      <div className={styles.chart}>
        <div className={styles.yAxis} aria-hidden="true">
          {ticks(top).map((tick) => (
            <span key={tick} style={{ top: `${y(tick)}%` }}>
              {tick}
            </span>
          ))}
        </div>
        {/* 整张图是一个停靠点：左右键逐天看 */}
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
        <div
          className={styles.plot}
          role="group"
          aria-label={`${title}，用左右方向键逐天查看`}
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          onKeyDown={move}
          onFocus={() => setPicked((now) => now ?? last)}
          onPointerDown={point}
          onPointerMove={point}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {ticks(top).map((tick) => (
              <line key={tick} className={styles.grid} x1="0" x2="100" y1={y(tick)} y2={y(tick)} />
            ))}
            {last > 0 && (
              <>
                <polygon className={styles.area} points={`0,100 ${path} 100,100`} />
                <polyline className={styles.line} points={path} />
              </>
            )}
            {active !== null && (
              <line className={styles.cursor} x1={x(active)} x2={x(active)} y1="0" y2="100" />
            )}
            <path className={styles.dot} data-dot="last" d={dot(last)} />
            {active !== null && <path className={styles.dot} d={dot(active)} />}
          </svg>
          <span
            className={styles.endValue}
            data-testid="last-value"
            style={{ left: `${x(last)}%`, top: `${y(points[last].value)}%` }}
          >
            {points[last].value}
          </span>
        </div>
        <div className={styles.xAxis} aria-hidden="true">
          {marks.map((i) => (
            <span
              key={i}
              style={{ left: `${x(i)}%` }}
              data-align={last === 0 ? 'middle' : i === 0 ? 'start' : i === last ? 'end' : 'middle'}
            >
              {day(points[i].date)}
            </span>
          ))}
        </div>
      </div>
      <p className={styles.readout} aria-live="polite">
        {active === null
          ? '点图，或聚焦后按左右方向键看某一天'
          : `${spoken(points[active].date)}：${points[active].value} ${unit}`}
      </p>
      <DataTable title={title} head={['日期', unit]} rows={points.map((p) => [p.date, p.value])} />
    </ChartCard>
  )
}
