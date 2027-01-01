import { useCallback, useEffect, useRef } from 'react'
import { Link } from 'react-router'
import form from '../../components/form/form.module.css'
import { Delayed } from '../../components/Delayed'
import type { Result } from '../../lib/admin-api/client'
import type { SiteStatus, UserList } from '../../lib/admin-api/types'
import styles from './admin.module.css'
import { BlockState } from './BlockState'
import { day } from './format'
import { text } from './text'
import { useAdminQuery } from './useAdminQuery'

type Item = UserList['items'][number]

const pageLink = (page: number) => ({
  pathname: '/admin',
  hash: page > 1 ? `#users/${page}` : '#users',
})

function statusText(status: 'not_ready' | 'unavailable') {
  return status === 'not_ready' ? text.notReady : text.unavailable
}

function secretaryText(status: SiteStatus, value: Item['secretary']) {
  if (status !== 'ok') return statusText(status)
  if (!value) return text.unknown
  if (value.usage === 'on') return text.usage(value.activeDays, value.messages)
  return value.usage === 'off' ? text.off : text.noUsage
}

function blogText(status: SiteStatus, value: number | undefined) {
  if (status !== 'ok') return statusText(status)
  return value ?? text.unknown
}

export function UsersView({
  page,
  load,
  cached,
  returnTo,
  notice,
  onOpen,
  onLoaded,
  onLost,
}: {
  page: number
  load: (page: number) => Promise<Result<UserList>>
  cached: UserList | null
  /** 刚从这个人的页面返回：把焦点还给那一行 */
  returnTo: string | null
  notice: string | null
  onOpen: (id: string) => void
  onLoaded: (list: UserList) => void
  onLost: (kind: 'not_found' | 'mfa_required') => void
}) {
  const query = useCallback(() => load(page), [load, page])
  const [result, reload] = useAdminQuery(
    query,
    cached?.page === page ? { kind: 'ok', data: cached } : null,
  )
  const back = useRef<HTMLButtonElement>(null)
  const restored = useRef(false)

  useEffect(() => {
    if (result?.kind === 'ok') onLoaded(result.data)
    else if (result && result.kind !== 'unreachable') onLost(result.kind)
  }, [result, onLoaded, onLost])

  useEffect(() => {
    if (restored.current || !back.current) return
    restored.current = true
    if (document.activeElement === document.body) back.current.focus()
  })

  if (!result) {
    return (
      <Delayed>
        <p role="status">{text.loading}</p>
      </Delayed>
    )
  }
  if (result.kind === 'unreachable') {
    return (
      <div className={styles.intro}>
        <p>{text.unreachable}</p>
        <button type="button" className={form.secondaryButton} onClick={reload}>
          {text.retry}
        </button>
      </div>
    )
  }
  if (result.kind !== 'ok') return null

  const { items, total, pageSize, secretaryStatus, blogStatus } = result.data
  const shown = result.data.page
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const sites = [
    { name: text.secretary, status: secretaryStatus },
    { name: text.blog, status: blogStatus },
  ]
  // 两个都读不出来也只放一个重试
  const retryAt = sites.find((site) => site.status === 'unavailable')?.name

  return (
    <>
      {notice && <p role="status">{notice}</p>}
      {sites.map(
        (site) =>
          site.status !== 'ok' && (
            <BlockState
              key={site.name}
              name={site.name}
              status={site.status}
              onRetry={site.name === retryAt ? reload : undefined}
            />
          ),
      )}
      {total === 0 ? (
        <p>{text.noUsers}</p>
      ) : items.length === 0 ? (
        <p>
          {text.emptyPage} <Link to={pageLink(1)}>{text.firstPage}</Link>
        </p>
      ) : (
        <section className={styles.card}>
          {/* 窄屏时表格在框里横向滚动，键盘也要能滚 */}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
          <div className={styles.scroll} role="region" aria-label={text.userList} tabIndex={0}>
            <table className={styles.table}>
              <thead>
                <tr>
                  {text.columns.map((column) => (
                    <th key={column} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">
                      <button
                        type="button"
                        className={styles.person}
                        ref={item.id === returnTo ? back : undefined}
                        onClick={() => onOpen(item.id)}
                      >
                        {item.nickname ?? text.noNickname}
                      </button>
                      <span className={styles.email}>{item.email}</span>
                    </th>
                    <td>{day(item.createdAt)}</td>
                    <td>{item.lastSeenAt ? day(item.lastSeenAt) : text.unknown}</td>
                    <td>{secretaryText(secretaryStatus, item.secretary)}</td>
                    <td>{blogText(blogStatus, item.blog?.publishedPosts)}</td>
                    <td>{blogText(blogStatus, item.blog?.likesAndFavorites)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {total > 0 && <p className={styles.note}>{text.total(total)}</p>}
      {items.length > 0 && <p className={styles.box}>{text.usersNote}</p>}
      {pages > 1 && items.length > 0 && (
        <nav className={styles.pager} aria-label={text.pagination}>
          {shown > 1 && <Link to={pageLink(shown - 1)}>{text.prev}</Link>}
          <span className={styles.note}>{text.pageOf(shown, pages)}</span>
          {shown < pages && <Link to={pageLink(shown + 1)}>{text.next}</Link>}
        </nav>
      )}
    </>
  )
}
