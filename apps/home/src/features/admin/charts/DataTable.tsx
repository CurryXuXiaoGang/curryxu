import styles from './charts.module.css'

/** 每张图配的数值表：收着，要看再展开 */
export function DataTable({
  title,
  head,
  rows,
}: {
  title: string
  head: string[]
  rows: (string | number)[][]
}) {
  return (
    <details className={styles.details}>
      <summary>
        看表格<span className={styles.srOnly}>：{title}</span>
      </summary>
      {/* 宽表格在自己的框里滚动，框要能用键盘滚 */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div role="region" aria-label={`${title}的表格`} tabIndex={0} className={styles.scroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              {head.map((cell) => (
                <th key={cell} scope="col">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, ...values], i) => (
              <tr key={i}>
                <th scope="row">{name}</th>
                {values.map((value, j) => (
                  <td key={j}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
