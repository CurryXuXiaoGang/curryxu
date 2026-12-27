import { useI18n } from '../../lib/i18n'
import { content } from './content'
import styles from './sections.module.css'

/** 博客还没有文章，只显示占位，不发任何请求 */
export function LatestPosts() {
  const text = content[useI18n().lang]
  return (
    <section className={`container ${styles.section}`} aria-labelledby="posts-title">
      <h2 id="posts-title" className={styles.sectionTitle}>
        {text.latestPosts}
      </h2>
      <div className={styles.soon}>
        <p className={styles.soonTitle}>{text.comingSoon}</p>
        <p className={styles.soonHint}>{text.comingSoonHint}</p>
      </div>
    </section>
  )
}
