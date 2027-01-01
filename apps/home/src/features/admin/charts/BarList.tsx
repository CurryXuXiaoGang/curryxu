import { ChartCard } from './ChartCard'
import styles from './charts.module.css'
import { DataTable } from './DataTable'

export interface Bar {
  label: string
  value: number
}

/** 一组横条。数值就写在旁边，不靠长短一种方式 */
export function BarList({
  title,
  rows,
  unit,
  empty,
  note,
}: {
  title: string
  rows: Bar[]
  unit: string
  empty: string
  note?: string
}) {
  const max = Math.max(1, ...rows.map((row) => row.value))
  return (
    <ChartCard title={title}>
      {note && <p className={styles.muted}>{note}</p>}
      {rows.length === 0 ? (
        <p className={styles.muted}>{empty}</p>
      ) : (
        <>
          <ul className={styles.bars}>
            {rows.map((row, i) => (
              <li key={i}>
                <span className={styles.barLabel}>{row.label}</span>
                <span className={styles.track} aria-hidden="true">
                  <i style={{ width: `${(row.value * 100) / max}%` }} />
                </span>
                <span className={styles.barValue}>
                  {row.value}
                  <span className={styles.srOnly}> {unit}</span>
                </span>
              </li>
            ))}
          </ul>
          <DataTable
            title={title}
            head={['项目', unit]}
            rows={rows.map((r) => [r.label, r.value])}
          />
        </>
      )}
    </ChartCard>
  )
}
