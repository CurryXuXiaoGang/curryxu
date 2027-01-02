import form from '../../components/form/form.module.css'
import type { SiteStatus, Todo } from '../../lib/admin-api/types'
import styles from './admin.module.css'
import { BLOG_ADMIN, PLUGIN_REVIEW, siteCount, siteGroups, type Site } from './groups'
import { Icon } from './icons'
import { text } from './text'

const FEEDBACK = 'https://github.com/CurryXuXiaoGang/mysecretary/issues'

const SITES = [
  { site: 'secretary', name: text.secretary, icon: 'chat' },
  { site: 'blog', name: text.blog, icon: 'doc' },
] as const

/** 日期和时分不从中间折开：放不下就整个换行 */
function keepTimes(meta: string) {
  return meta.split(/((?:\d{4}-)?\d{2}-\d{2} \d{2}:\d{2})/).map((part, i) =>
    i % 2 ? (
      <span key={i} className={styles.nowrap}>
        {part}
      </span>
    ) : (
      part
    ),
  )
}

/** 没有事、没接上、读不出来：一个图标、一句结论、一句说明 */
function Blank({
  status,
  note,
  retryName,
  onRetry,
}: {
  status: SiteStatus
  note: string
  retryName: string
  onRetry: () => void
}) {
  return (
    <div className={styles.blank}>
      <span className={`${styles.mark} ${styles[status]}`}>
        <Icon name={status === 'ok' ? 'check' : status === 'not_ready' ? 'plug' : 'alert'} />
      </span>
      <p className={styles.what}>
        <strong>{status === 'ok' ? text.nothing : text.state[status]}</strong>
        <span className={styles.note}>{note}</span>
      </p>
      {status === 'unavailable' && (
        <button
          type="button"
          className={`${form.secondaryButton} ${styles.action}`}
          onClick={onRetry}
        >
          {text.retry}
          <span className={styles.srOnly}>（{retryName}）</span>
        </button>
      )}
    </div>
  )
}

function note(todo: Todo, site: Site): string {
  const status = todo[site].status
  if (status === 'unavailable') return text.unavailableNote
  if (site === 'secretary') return status === 'ok' ? text.secretaryEmpty : text.secretaryLater
  if (status !== 'ok') return text.blogLater
  const withComments = todo.blog.status === 'ok' && todo.blog.commentsTotal !== undefined
  return withComments ? text.blogEmptyWithComments : text.blogEmpty
}

function SitePanel({
  todo,
  site,
  name,
  icon,
  onRetry,
}: (typeof SITES)[number] & { todo: Todo; onRetry: () => void }) {
  const { status } = todo[site]
  const count = siteCount(todo, site)
  // 博客没给评论数：有事时在清单下面带一句（空块的说明里已经有）
  const commentsLater = todo.blog.status === 'ok' && todo.blog.commentsTotal === undefined

  return (
    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <span className={styles.icon}>
          <Icon name={icon} />
        </span>
        <h2 className={styles.cardTitle}>{name}</h2>
        <span className={`${styles.status} ${styles[status]}`}>{text.state[status]}</span>
        {count > 0 && (
          <span className={styles.count}>
            <span>{count}</span>
            <span className={styles.srOnly}> 件</span>
          </span>
        )}
      </div>

      {count > 0 ? (
        <>
          <ul className={styles.list} aria-label={text.listOf(name)}>
            {siteGroups(todo, site).flatMap(({ rows, total, moreHref }, i) => [
              ...rows.map((row) => (
                <li key={row.key}>
                  <div className={styles.what}>
                    <strong>{row.title}</strong>
                    <span className={styles.note}>
                      <span className={styles.tag}>{row.tag}</span>
                      {keepTimes(row.meta)}
                    </span>
                  </div>
                  <a className={`${form.secondaryButton} ${styles.action}`} href={row.href}>
                    {row.action}
                  </a>
                </li>
              )),
              moreHref && total > rows.length ? (
                <li key={`more:${i}`}>
                  <a href={moreHref}>{text.more(total - rows.length)}</a>
                </li>
              ) : null,
            ])}
          </ul>
          {site === 'blog' && commentsLater && <p className={styles.note}>{text.commentsLater}</p>}
        </>
      ) : (
        <Blank status={status} note={note(todo, site)} retryName={name} onRetry={onRetry} />
      )}

      {/* 博客后台接上以后才有，现在点过去是页面不存在 */}
      {(site === 'secretary' || status === 'ok') && (
        <div className={styles.links}>
          {site === 'secretary' ? (
            <>
              <a href={PLUGIN_REVIEW}>{text.openReview}</a>
              <a href={FEEDBACK}>{text.feedback}</a>
            </>
          ) : (
            <a href={BLOG_ADMIN}>{text.openBlogAdmin}</a>
          )}
        </div>
      )}
    </section>
  )
}

export function TodoList({ todo, onRetry }: { todo: Todo; onRetry: () => void }) {
  return (
    <div className={styles.board}>
      {SITES.map((entry) => (
        <SitePanel key={entry.site} {...entry} todo={todo} onRetry={onRetry} />
      ))}
    </div>
  )
}
