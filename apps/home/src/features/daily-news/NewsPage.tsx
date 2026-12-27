import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { loadDigest, loadIndex, type Digest, type SectionKey } from '../../lib/daily-feed'
import { useI18n } from '../../lib/i18n'
import { content } from './content'
import { Markdown } from './Markdown'
import styles from './NewsPage.module.css'

const SECTIONS: SectionKey[] = ['rss', 'github', 'hackernews', 'insights']
const SOURCE_URL = 'https://github.com/YeeKal/ai-daily'

/** ?date= 指定的那一期，没带参数时是最新一期 */
function useDigest(requested: string | null): Digest | null {
  const [loaded, setLoaded] = useState<{ requested: string | null; digest: Digest | null }>()
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const dates = await loadIndex(controller.signal)
      const date = requested ?? dates[0]
      // 只请求列表里有的日期：loadDigest 不校验参数，它会拼进请求地址
      const digest = dates.includes(date) ? await loadDigest(date, controller.signal) : null
      if (!controller.signal.aborted) setLoaded({ requested, digest })
    }
    // 读取失败时只留页头，失败提示与重试还没做
    load().catch(() => {})
    return () => controller.abort()
  }, [requested])
  // 换了日期后，上一期的正文不再显示
  return loaded?.requested === requested ? loaded.digest : null
}

export function NewsPage() {
  const { lang, t } = useI18n()
  const text = content[lang]
  const [params] = useSearchParams()
  const digest = useDigest(params.get('date'))
  const [before, after] = text.builtOn
  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.column}>
        <h1 className={styles.title}>{t.dailyNews}</h1>
        <p className={styles.intro}>{text.intro}</p>
        {digest && (
          <article key={digest.date}>
            <p className={styles.date}>
              <time dateTime={digest.date}>{digest.date}</time>
            </p>
            <p className={styles.note}>{text.aiNotice}</p>
            {SECTIONS.map((key) => {
              const source = digest.sections[key]
              if (!source) return null
              return (
                <section key={key} className={styles.section} aria-labelledby={`news-${key}`}>
                  <h2 id={`news-${key}`} className={styles.sectionTitle}>
                    {text.sections[key]}
                  </h2>
                  <div lang="zh-CN">
                    <Markdown source={source} label={text.sections[key]} />
                  </div>
                </section>
              )
            })}
          </article>
        )}
        <p className={`${styles.note} ${styles.source}`}>
          {before}
          <a href={SOURCE_URL}>AI Daily</a>
          {after}
        </p>
      </div>
    </div>
  )
}
