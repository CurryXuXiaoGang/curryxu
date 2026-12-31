import { useCallback, useEffect, useRef, useState, type FocusEvent } from 'react'
import { Delayed } from '../../components/Delayed'
import { useBackCacheRestore } from '../../components/useBackCacheRestore'
import { loadRecentPosts, PostsError, shanghaiDate, type Post } from '../../lib/blog-posts'
import { origins } from '../../lib/config/origins'
import { useI18n, type Lang } from '../../lib/i18n'
import { content } from './content'
import posts from './LatestPosts.module.css'
import styles from './sections.module.css'

/** 博客最近的 3 篇；null 是还在等。取不到和没有文章一样是空的，只在控制台留一条警告 */
function useRecentPosts(lang: Lang) {
  // 发请求时才读：语言不能进 load 的依赖，否则切换语言就会引出请求
  const requested = useRef(lang)
  useEffect(() => {
    requested.current = lang
  }, [lang])
  const [items, setItems] = useState<Post[] | null>(null)
  const current = useRef<AbortController | null>(null)
  // 依赖里没有语言：切换语言不再请求。重取时先留着旧内容
  const load = useCallback(() => {
    current.current?.abort()
    const controller = new AbortController()
    current.current = controller
    loadRecentPosts(origins.blog, requested.current, controller.signal).then(
      (next) => {
        if (!controller.signal.aborted) setItems(next)
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        // 只写原因类别
        const reason = error instanceof PostsError ? error.reason : '网络或被拦'
        console.warn(`最近的文章没取到：${reason}`)
        setItems([])
      },
    )
  }, [])
  useEffect(() => {
    load()
    return () => current.current?.abort()
  }, [load])
  // 从后退缓存恢复时不会重新加载，下线的文章要重新确认
  useBackCacheRestore(load)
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
  return (
    <li className={posts.item}>
      <a className={posts.cardLink} href={post.url} onFocus={reveal}>
        <h3 className={posts.title} lang="zh-CN">
          {post.title}
        </h3>
        {post.summary !== '' && (
          <p className={posts.summary} lang="zh-CN">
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
        {/* 各种状态都在，答复到达时不跳 */}
        {text.postsNote !== '' && <p className={posts.note}>{text.postsNote}</p>}
      </div>
      <div className={posts.slot}>
        {items === null && (
          <Delayed>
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
