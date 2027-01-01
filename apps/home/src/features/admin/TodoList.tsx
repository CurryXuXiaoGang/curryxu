import form from '../../components/form/form.module.css'
import type { Todo } from '../../lib/admin-api/types'
import { origins } from '../../lib/config/origins'
import styles from './admin.module.css'
import { text } from './text'

const FEEDBACK = 'https://github.com/CurryXuXiaoGang/mysecretary/issues'

// sv-SE 的写法正好是 2027-01-01 11:04
const beijing = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'short',
  timeStyle: 'short',
})
const at = (iso: string) => beijing.format(new Date(iso))

interface Row {
  key: string
  title: string
  tag: string
  tone?: string
  meta: string
  href: string
  action: string
}

const BLOG_ADMIN = `${origins.blog}/write/admin`
const BLOG_COMMENTS = `${origins.blog}/write/comments`
const PLUGIN_REVIEW = `${origins.secretary}/plugin/market-review`

/** 一类事：列出来的行和总条数；没列全时用 moreHref 链到原站 */
interface Group {
  rows: Row[]
  total: number
  moreHref?: string
}

function groups({ blog, secretary }: Todo) {
  const all: Group[] = []

  if (blog.status === 'ok') {
    const posts = blog.posts.map((post) => ({
      key: `post:${post.id}`,
      title: post.title,
      tag: text.post,
      tone: styles.blog,
      meta: `${post.penName}，${post.isUpdate ? '修改' : '新文章'}，${at(post.submittedAt)} 提交`,
      href: `${BLOG_ADMIN}/review?id=${encodeURIComponent(post.id)}`,
      action: text.review,
    }))
    const profiles = blog.profiles.map((profile, i) => ({
      key: `profile:${i}`,
      title:
        profile.penName === profile.proposedPenName
          ? `「${profile.penName}」修改了简介`
          : `想改笔名：${profile.penName} → ${profile.proposedPenName}`,
      tag: text.profile,
      meta: `${at(profile.submittedAt)} 提交`,
      href: BLOG_ADMIN,
      action: text.review,
    }))
    all.push({ rows: posts, total: blog.postsTotal, moreHref: BLOG_ADMIN })
    all.push({ rows: profiles, total: blog.profilesTotal, moreHref: BLOG_ADMIN })
    if (blog.commentsTotal) {
      const comments = {
        key: 'comments',
        title: `${blog.commentsTotal} 条评论待审核`,
        tag: text.comment,
        meta: '',
        href: BLOG_COMMENTS,
        action: text.review,
      }
      // 评论只给总数，一行代表全部
      all.push({ rows: [comments], total: blog.commentsTotal })
    }
  }

  if (secretary.status === 'ok') {
    const plugins = secretary.plugins.map((plugin, i) => ({
      key: `plugin:${i}`,
      title: `「${plugin.name}」`,
      tag: text.plugin,
      tone: styles.warm,
      meta: [
        plugin.authorName,
        plugin.isUpdate ? '更新' : '新插件',
        `${at(plugin.submittedAt)} 提交`,
      ]
        .filter(Boolean)
        .join('，'),
      href: PLUGIN_REVIEW,
      action: text.review,
    }))
    const reports = secretary.reports.map((report, i) => ({
      key: `report:${i}`,
      title: `「${report.name}」被反映 ${report.count} 个问题`,
      tag: text.report,
      meta: `最近一条 ${at(report.latestAt)}`,
      href: PLUGIN_REVIEW,
      action: text.look,
    }))
    all.push({ rows: plugins, total: secretary.pluginsTotal, moreHref: PLUGIN_REVIEW })
    all.push({ rows: reports, total: secretary.reportsTotal, moreHref: PLUGIN_REVIEW })
  }

  return all
}

export function todoTotal(todo: Todo): number {
  return groups(todo).reduce((sum, { total }) => sum + total, 0)
}

export function TodoList({ todo, onRetry }: { todo: Todo; onRetry: () => void }) {
  const all = groups(todo)
  const sites = [
    { name: text.secretary, status: todo.secretary.status },
    { name: text.blog, status: todo.blog.status },
  ]
  const broken = sites.filter((site) => site.status !== 'ok')
  const hasRows = all.some(({ total }) => total > 0)
  const noComments = todo.blog.status !== 'ok' || todo.blog.commentsTotal === undefined

  return (
    <>
      <section className={styles.card}>
        <h2 className={styles.cardTitle}>{text.waiting}</h2>
        {hasRows && (
          <ul className={styles.list} aria-label={text.waiting}>
            {all.flatMap(({ rows, total, moreHref }, i) => [
              ...rows.map((row) => (
                <li key={row.key} className={styles.row}>
                  <div className={styles.what}>
                    <strong>{row.title}</strong>
                    <span className={styles.note}>
                      <span className={`${styles.tag} ${row.tone ?? ''}`}>{row.tag}</span>
                      {row.meta}
                    </span>
                  </div>
                  <a className={`${form.primaryButton} ${styles.action}`} href={row.href}>
                    {row.action}
                  </a>
                </li>
              )),
              moreHref && total > rows.length ? (
                <li key={`more:${i}`} className={styles.row}>
                  <a href={moreHref}>{text.more(total - rows.length)}</a>
                </li>
              ) : null,
            ])}
          </ul>
        )}
        {!hasRows && broken.length === 0 && <p className={styles.empty}>{text.nothing}</p>}
        {broken.map((site) => (
          <div key={site.name} className={styles.row}>
            <p className={styles.what}>
              {site.name}：{site.status === 'not_ready' ? text.notReady : text.unavailable}
            </p>
            {site.status === 'unavailable' && (
              <button
                type="button"
                className={`${form.secondaryButton} ${styles.action}`}
                onClick={onRetry}
              >
                {text.retry}
              </button>
            )}
          </div>
        ))}
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>{text.others}</h2>
        <div className={styles.row}>
          <div className={styles.what}>
            <strong>{text.comments}</strong>
            <span className={styles.note}>
              {noComments ? text.commentsLater : text.commentsNow}
            </span>
          </div>
        </div>
        <div className={styles.row}>
          <div className={styles.what}>
            <strong>{text.feedback}</strong>
            <span className={styles.note}>{text.feedbackNote}</span>
          </div>
          <a className={`${form.secondaryButton} ${styles.action}`} href={FEEDBACK}>
            {text.open}
          </a>
        </div>
      </section>

      <p className={styles.box}>{text.note}</p>
    </>
  )
}
