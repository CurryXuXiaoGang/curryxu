import type { ReactNode } from 'react'
import styles from './charts.module.css'

export function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.card}>
      <h2 className={styles.title}>{title}</h2>
      {children}
    </section>
  )
}
