import { useCallback, useEffect, useRef, useState } from 'react'
import form from '../../components/form/form.module.css'
import { useBackCacheRestore } from '../../components/useBackCacheRestore'
import { useViewFocus } from '../../components/useViewFocus'
import { createAdminApi, type TodoResult } from '../../lib/admin-api/client'
import { origins } from '../../lib/config/origins'
import { withNext } from '../../lib/next-url'
import styles from './admin.module.css'
import { NotFoundView } from './NotFoundView'
import { text } from './text'
import { TodoList, todoTotal } from './TodoList'

const api = createAdminApi()

export function AdminPage() {
  // null：还不知道是谁，什么都不画
  const [result, setResult] = useState<TodoResult | null>(null)
  const latest = useRef(0)
  const view =
    result &&
    (result.kind === 'ok'
      ? `ok:${result.todo.secretary.status}:${result.todo.blog.status}`
      : result.kind)
  const [heading, expectChange] = useViewFocus(view)

  const load = useCallback(() => {
    const ticket = ++latest.current
    void api.todo().then((next) => {
      // 先发的回复可能后到，只认最后一次
      if (ticket === latest.current) setResult(next)
    })
  }, [])

  useEffect(load, [load])
  useBackCacheRestore(
    useCallback(() => {
      setResult(null)
      load()
    }, [load]),
  )

  useEffect(() => {
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex'
    document.head.append(robots)
    return () => robots.remove()
  }, [])

  const known = result?.kind === 'ok' || result?.kind === 'mfa_required'
  useEffect(() => {
    if (result?.kind === 'not_found') return // NotFoundView 自己设
    document.documentElement.lang = 'zh-CN'
    document.title = known ? text.pageTitle : 'curryxu'
  }, [result, known])

  const retry = () => {
    expectChange()
    load()
  }

  if (!result) return null
  if (result.kind === 'not_found') return <NotFoundView />

  if (result.kind === 'unreachable') {
    return (
      <main className={styles.page}>
        <h1 ref={heading} tabIndex={-1}>
          {text.unreachable}
        </h1>
        <button type="button" className={form.secondaryButton} onClick={retry}>
          {text.retry}
        </button>
      </main>
    )
  }

  const total = result.kind === 'ok' ? todoTotal(result.todo) : 0

  return (
    <main className={styles.page}>
      <p className={styles.crumb}>{text.crumb}</p>
      {result.kind === 'ok' ? (
        <>
          <div className={styles.tabs}>
            <h1 ref={heading} tabIndex={-1} className={styles.tab}>
              {text.todo}
              {total > 0 && <span className={styles.badge}>{total}</span>}
            </h1>
            <button
              type="button"
              className={`${form.secondaryButton} ${styles.refresh}`}
              onClick={load}
            >
              {text.refresh}
            </button>
          </div>
          <TodoList todo={result.todo} onRetry={retry} />
        </>
      ) : (
        <>
          <h1 ref={heading} tabIndex={-1}>
            {text.mfaTitle}
          </h1>
          <p>{text.mfaBody}</p>
          <a
            className={form.primaryButton}
            href={withNext('/login?mfa=1', `${origins.home}/admin`)}
          >
            {text.mfaLink}
          </a>
        </>
      )}
    </main>
  )
}
