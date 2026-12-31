import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FocusEvent } from 'react'
import { Delayed } from '../../components/Delayed'
import { useBackCacheRestore } from '../../components/useBackCacheRestore'
import { loadRecentPosts, PostsError, shanghaiDate, type Post } from '../../lib/blog-posts'
import { origins } from '../../lib/config/origins'
import { useI18n, type Lang } from '../../lib/i18n'
import { content } from './content'
import posts from './LatestPosts.module.css'
import styles from './sections.module.css'

type Shown = { lang: Lang; items: Post[] }

/**
 * 当前界面语言要列的文章；null 是还在等。取不到和没有文章一样是空的，只在控制台留一条警告。
 * 结果按界面语言记着，只活在组件里
 */
function useRecentPosts(lang: Lang) {
  // round 每从后退缓存恢复一次加一：在途的请求也要重发
  const [{ round, known }, setRecords] = useState<{
    round: number
    known: Partial<Record<Lang, Post[]>>
  }>({ round: 0, known: {} })
  // 恢复前屏幕上的内容，留到新答复为止。不放进记录：它没有经过确认
  const [held, setHeld] = useState<Shown | null>(null)
  // 渲染时直接丢：语言一换，切回来也不能再拿出来
  if (held && held.lang !== lang) setHeld(null)

  const recorded = known[lang]
  const items = recorded ?? (held?.lang === lang ? held.items : null)
  const missing = recorded === undefined
  // 记录在恢复时清空，这里拿到的都是确认过的
  const other = known[lang === 'zh' ? 'en' : 'zh']

  const inFlight = useRef<AbortController | null>(null)
  useEffect(() => {
    if (!missing) return
    const controller = new AbortController()
    inFlight.current = controller
    const record = (next: Partial<Record<Lang, Post[]>>) => {
      setRecords((current) => ({ ...current, known: { ...current.known, ...next } }))
      setHeld(null)
    }
    loadRecentPosts(origins.blog, lang, controller.signal, other).then(
      (next) => {
        if (controller.signal.aborted) return
        // 借来的就是另一种语言的列表，两种都空也一样：不用再问一次
        const both = next.length === 0 || next[0].language !== lang
        record(both ? { zh: next, en: next } : { [lang]: next })
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        // 只写原因类别
        const reason = error instanceof PostsError ? error.reason : '网络或被拦'
        console.warn(`最近的文章没取到：${reason}`)
        record({ [lang]: [] })
      },
    )
    return () => controller.abort()
  }, [lang, missing, round, other])

  const screen = useRef<Shown | null>(null)
  useLayoutEffect(() => {
    screen.current = items && { lang, items }
  }, [lang, items])
  // 从后退缓存恢复时不会重新加载，下线的文章要重新确认。
  // 站内跳转回来后，语言恢复的监听排在这个前面，所以不靠先后：两个监听之间不会重新渲染，
  // 这里也不读界面语言
  const restore = useCallback(() => {
    // 不能等 effect 清理：渲染前到达的旧答复会盖在清空后的记录上
    inFlight.current?.abort()
    setHeld(screen.current)
    setRecords((current) => ({ round: current.round + 1, known: {} }))
  }, [])
  useBackCacheRestore(restore, true)

  return items
}

/**
 * 手机上露出一角的格子，浏览器认为已经看得见，聚焦时不会滚过去。
 * 只管键盘：按下指针时滚动会让点击落到别处
 */
function reveal({ currentTarget }: FocusEvent<HTMLAnchorElement>) {
  if (!currentTarget.matches(':focus-visible')) return
  currentTarget.scrollIntoView({ block: 'nearest', inline: 'start' })
}

function PostCard({ post }: { post: Post }) {
  const htmlLang = post.language === 'zh' ? 'zh-CN' : 'en'
  return (
    <li className={posts.item}>
      <a className={posts.cardLink} href={post.url} onFocus={reveal}>
        <h3 className={posts.title} lang={htmlLang}>
          {post.title}
        </h3>
        {post.summary !== '' && (
          <p className={posts.summary} lang={htmlLang}>
            {post.summary}
          </p>
        )}
        <time className={posts.date} dateTime={post.publishedAt}>
          {shanghaiDate(post.publishedAt)}
        </time>
      </a>
    </li>
  )
}

function Skeleton() {
  return (
    <ul className={posts.list} aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <li key={index} className={`${posts.item} ${posts.skeleton}`} data-skeleton />
      ))}
    </ul>
  )
}

export function LatestPosts() {
  const { lang } = useI18n()
  const text = content[lang]
  const items = useRecentPosts(lang)
  return (
    <section className={`container ${styles.section}`} aria-labelledby="posts-title">
      <div className={posts.head}>
        <h2 id="posts-title" className={styles.sectionTitle}>
          {text.latestPosts}
        </h2>
        {items !== null && items.length > 0 && items[0].language !== lang && (
          <p className={posts.note}>{text.otherLanguageNote}</p>
        )}
      </div>
      <div className={posts.slot}>
        {/* key：每种语言的等待各自从头计 1 秒 */}
        {items === null && (
          <Delayed key={lang}>
            <Skeleton />
          </Delayed>
        )}
        {items?.length === 0 && (
          <div className={posts.soon}>
            <p className={posts.soonTitle}>{text.comingSoon}</p>
            <p className={posts.soonHint}>{text.comingSoonHint}</p>
          </div>
        )}
        {items !== null && items.length > 0 && (
          <ul className={posts.list}>
            {items.map((post, index) => (
              <PostCard key={index} post={post} />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
