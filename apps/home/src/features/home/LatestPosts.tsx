import { useEffect, useState } from 'react'
import { loadRecentPosts, shanghaiDate, type Post } from '../../lib/blog-posts'
import { origins } from '../../lib/config/origins'
import { useI18n } from '../../lib/i18n'
import { content } from './content'
import posts from './LatestPosts.module.css'
import styles from './sections.module.css'

/** 博客最近的 3 篇；null 是还在等 */
function useRecentPosts() {
  const [items, setItems] = useState<Post[] | null>(null)
  // 依赖里没有语言：切换语言不再请求
  useEffect(() => {
    const controller = new AbortController()
    loadRecentPosts(origins.blog, controller.signal).then(setItems, () => {})
    return () => controller.abort()
  }, [])
  return items
}

function PostCard({ post }: { post: Post }) {
  return (
    <li className={posts.item}>
      <a className={posts.cardLink} href={post.url}>
        <h3 className={posts.title}>{post.title}</h3>
        {post.summary !== '' && <p className={posts.summary}>{post.summary}</p>}
        <time className={posts.date} dateTime={post.publishedAt}>
          {shanghaiDate(post.publishedAt)}
        </time>
      </a>
    </li>
  )
}

export function LatestPosts() {
  const text = content[useI18n().lang]
  const items = useRecentPosts()
  return (
    <section className={`container ${styles.section}`} aria-labelledby="posts-title">
      <h2 id="posts-title" className={styles.sectionTitle}>
        {text.latestPosts}
      </h2>
      <div className={posts.slot}>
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
