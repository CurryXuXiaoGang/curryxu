import { useState, type KeyboardEvent } from 'react'
import { ChartCard } from './ChartCard'
import styles from './charts.module.css'
import { DataTable } from './DataTable'
import { heatLevel, legendRanges } from './scale'

export interface Cell {
  /** 1 到 7，周一起 */
  weekday: number
  /** 0 到 23 */
  hour: number
  users: number
}

const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)

/** 按星期和钟点的格子图：同一色相，人越多越深（深色下越亮） */
export function HeatMap({ title, cells, empty }: { title: string; cells: Cell[]; empty: string }) {
  const [picked, setPicked] = useState<{ day: number; hour: number } | null>(null)

  if (cells.length === 0) {
    return (
      <ChartCard title={title}>
        <p className={styles.muted}>{empty}</p>
      </ChartCard>
    )
  }

  const grid = DAYS.map(() => HOURS.map(() => 0))
  for (const { weekday, hour, users } of cells) grid[weekday - 1][hour] = users
  const max = Math.max(1, ...cells.map((cell) => cell.users))

  const move = (event: KeyboardEvent) => {
    const step = {
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
    }[event.key]
    if (!step) return
    event.preventDefault()
    setPicked((now) => {
      const from = now ?? { day: 0, hour: 0 }
      return {
        day: Math.max(0, Math.min(6, from.day + step[0])),
        hour: Math.max(0, Math.min(23, from.hour + step[1])),
      }
    })
  }

  return (
    <ChartCard title={title}>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        className={styles.heat}
        role="group"
        aria-label={`${title}，用方向键逐格查看`}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        onKeyDown={move}
        onFocus={() => setPicked((now) => now ?? { day: 0, hour: 0 })}
      >
        <span />
        {HOURS.map((hour) => (
          <span key={hour} className={styles.hour} aria-hidden="true">
            {hour % 6 === 0 ? hour : ''}
          </span>
        ))}
        {grid.map((row, day) => [
          <span key={day} className={styles.day} aria-hidden="true">
            {DAYS[day]}
          </span>,
          ...row.map((users, hour) => (
            <i
              key={`${day}-${hour}`}
              aria-hidden="true"
              data-cell={`${day + 1}-${hour}`}
              data-level={heatLevel(users, max)}
              data-active={picked?.day === day && picked.hour === hour ? '' : undefined}
              onPointerDown={() => setPicked({ day, hour })}
              onPointerEnter={() => setPicked({ day, hour })}
            />
          )),
        ])}
      </div>
      <p className={styles.readout} aria-live="polite">
        {picked
          ? `${DAYS[picked.day]} ${picked.hour} 点：${grid[picked.day][picked.hour]} 人`
          : '点格子，或聚焦后按方向键看某个钟点'}
      </p>
      <ul className={styles.legend} aria-label="图例">
        <li>
          <i data-level="0" aria-hidden="true" />0 人
        </li>
        {legendRanges(max).map(({ level, from, to }) => (
          <li key={level}>
            <i data-level={level} aria-hidden="true" />
            {from === to ? from : `${from}–${to}`} 人
          </li>
        ))}
      </ul>
      <DataTable
        title={title}
        head={['星期', ...HOURS.map((hour) => `${hour} 点`)]}
        rows={grid.map((row, day) => [DAYS[day], ...row])}
      />
    </ChartCard>
  )
}
