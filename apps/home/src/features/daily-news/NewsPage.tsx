import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Delayed } from '../../components/Delayed'
import { loadDigest, loadIndex, todayInShanghai, type SectionKey } from '../../lib/daily-feed'
import { useI18n } from '../../lib/i18n'
import { content } from './content'
import { DateBar } from './DateBar'
import { Markdown } from './Markdown'
import styles from './NewsPage.module.css'

const SECTIONS: SectionKey[] = ['rss', 'github', 'hackernews', 'insights']
const SOURCE_URL = 'https://github.com/YeeKal/ai-daily'

type Load<T> = { status: 'loading' } | { status: 'ok'; value: T } | { status: 'failed' }

const LOADING = { status: 'loading' } as const

const readIndex = (_key: string, signal: AbortSignal) => loadIndex(signal)

/** 读 key 对应的数据；key 是 null 时不读。load 必须是固定的函数 */
function useLoad<T>(
  key: string | null,
  load: (key: string, signal: AbortSignal) => Promise<T>,
): [Load<T>, retry: () => void] {
  const [attempt, setAttempt] = useState(0)
  const [entry, setEntry] = useState<{ key: string | null; state: Load<T> }>({
    key,
    state: LOADING,
  })
  // 换了 key 就当场清掉，上一个 key 的正文和失败提示都不再显示
  if (entry.key !== key) setEntry({ key, state: LOADING })

  useEffect(() => {
    if (key === null) return
    const controller = new AbortController()
    const settle = (state: Load<T>) => {
      if (!controller.signal.aborted) setEntry({ key, state })
    }
    load(key, controller.signal).then(
      (value) => settle({ status: 'ok', value }),
      () => settle({ status: 'failed' }),
    )
    return () => controller.abort()
  }, [key, load, attempt])

  function retry() {
    setEntry({ key, state: LOADING })
    setAttempt(attempt + 1)
  }
  return [entry.key === key ? entry.state : LOADING, retry]
}

export function NewsPage() {
  const { lang, t } = useI18n()
  const text = content[lang]
  const [params] = useSearchParams()
  const [index, retryIndex] = useLoad('index', readIndex)
  const dates = index.status === 'ok' ? index.value : []
  // 空的 ?date= 等于没带
  const asked = params.get('date')
  const requested = asked || dates[0]
  // 只请求列表里有的日期：loadDigest 不校验参数，它会拼进请求地址
  const date = dates.includes(requested) ? requested : null
  const [day, retryDay] = useLoad(date, loadDigest)
  const digest = date && day.status === 'ok' ? day.value : null

  // 两步共用一个占位和一个失败提示，重试只重读失败的那一步
  const loading = index.status === 'loading' || (date !== null && day.status === 'loading')
  const retryFailed =
    index.status === 'failed' ? retryIndex : date && day.status === 'failed' ? retryDay : null
  const empty = index.status === 'ok' && dates.length === 0
  // 列表里没有这一天，或刚被撤下（日文件 403、404）
  const missing = dates.length > 0 && (date === null || (day.status === 'ok' && day.value === null))
  const todayPending = !asked && dates.length > 0 && dates[0] < todayInShanghai(new Date())

  const heading = useRef<HTMLHeadingElement>(null)
  // 「重试」和「查看最新一期」点完就消失，焦点不能跟着丢
  const focusHeading = () => heading.current?.focus()
  function retry() {
    focusHeading()
    retryFailed?.()
  }

  const [before, after] = text.builtOn
  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.column}>
        <h1 ref={heading} tabIndex={-1} className={styles.title}>
          {t.dailyNews}
        </h1>
        <p className={styles.intro}>{text.intro}</p>
        {todayPending && <p className={styles.pending}>{text.todayPending}</p>}
        {/* 读取中和失败时也留着：焦点不丢，还能换别的期 */}
        {date && <DateBar dates={dates} current={date} />}
        {loading && (
          <Delayed>
            <div role="status" className={styles.skeleton}>
              <span className={styles.srOnly}>{text.loading}</span>
            </div>
          </Delayed>
        )}
        {retryFailed && (
          <div className={styles.failure}>
            <p role="alert" className={styles.alert}>
              {text.loadFailed}
            </p>
            <button type="button" className={styles.retry} onClick={retry}>
              {t.retry}
            </button>
          </div>
        )}
        {empty && <p>{text.empty}</p>}
        {missing && (
          <div className={styles.missing}>
            <p>{text.missing}</p>
            <Link to="/news" className={styles.latest} onClick={focusHeading}>
              {text.readLatest}
            </Link>
          </div>
        )}
        {digest && (
          <article key={digest.date}>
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
                    {/* 正文是中文，区域名也用中文标题 */}
                    <Markdown source={source} label={content.zh.sections[key]} />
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
