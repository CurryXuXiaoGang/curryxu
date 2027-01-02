import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Shell } from '../../app/Shell'
import form from '../../components/form/form.module.css'
import { useBackCacheRestore } from '../../components/useBackCacheRestore'
import { useViewFocus } from '../../components/useViewFocus'
import { createAdminApi, type Result, type TodoResult } from '../../lib/admin-api/client'
import type { UserDetail, UserList } from '../../lib/admin-api/types'
import { origins } from '../../lib/config/origins'
import { I18nProvider } from '../../lib/i18n'
import { withNext } from '../../lib/next-url'
import styles from './admin.module.css'
import { NotFoundView } from './NotFoundView'
import { OverviewView } from './OverviewView'
import { day } from './format'
import { text } from './text'
import { TodoList } from './TodoList'
import { UsersView } from './UsersView'
import { UserView } from './UserView'
import { verdict } from './verdict'

const api = createAdminApi()

/**
 * 后台靠网址片段记标签和页码：页眉页脚里的 #main、#top 照默认走会把人带回清单。
 * 拦下默认跳转，自己移焦点、滚动；带修饰键的点击照旧
 */
function stayOnHash(event: MouseEvent) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
  const href = (event.target as Element).closest('a')?.getAttribute('href')
  if (href !== '#main' && href !== '#top') return
  event.preventDefault()
  // 回到顶部：焦点交给 body，下一个 Tab 从页面开头起
  const target = href === '#main' ? document.getElementById('main')! : document.body
  target.tabIndex = -1
  target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
  target.focus()
  if (href === '#top') {
    target.blur()
    window.scrollTo(0, 0)
  }
}

const TABS = [
  { tab: 'overview', hash: '', label: text.overview },
  { tab: 'users', hash: '#users', label: text.users },
] as const

// 标签和页码写在片段里，刷新停在原处；账号编号永远不进网址
function parseHash(hash: string) {
  const users = /^#users(?:\/(.*))?$/.exec(hash)
  // 不认识的片段和旧地址 #overview 都是总览
  if (!users) return { tab: 'overview' as const, page: 1 }
  const page = /^[1-9]\d{0,5}$/.test(users[1] ?? '') ? Number(users[1]) : 1
  return { tab: 'users' as const, page }
}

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

  const location = useLocation()
  const navigate = useNavigate()
  const { tab, page } = parseHash(location.hash)
  // 选中的人只记在内存里；历史记录只记「这是详情」
  const [selected, setSelected] = useState<string | null>(null)
  const [gone, setGone] = useState(false)
  const [userList, setUserList] = useState<UserList | null>(null)
  const detail =
    tab === 'users' && (location.state as { detail?: boolean } | null)?.detail ? selected : null

  // 点开的那个人：页眉行要用
  const [person, setPerson] = useState<Result<UserDetail> | null>(null)
  const [version, setVersion] = useState(0)

  // 哪个请求先发现失去资格都算：还在路上的清单回复作废，已经读到的数清掉
  const lose = useCallback((kind: 'not_found' | 'mfa_required') => {
    latest.current++
    setUserList(null)
    setPerson(null)
    setResult({ kind })
  }, [])
  const refresh = () => {
    setVersion((n) => n + 1)
    load()
  }
  const open = (id: string) => {
    setSelected(id)
    setPerson(null)
    setGone(false)
    void navigate(location, { state: { detail: true } })
  }
  const leaveGone = useCallback(() => {
    setSelected(null)
    setUserList(null)
    setGone(true)
    void navigate({ hash: location.hash }, { replace: true })
  }, [navigate, location.hash])

  useEffect(load, [load])
  useBackCacheRestore(
    useCallback(() => {
      setResult(null)
      setUserList(null)
      setPerson(null)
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

  // 铺满屏幕：页眉、内容、页脚的宽度上限一起换掉
  useLayoutEffect(() => {
    if (!known) return
    document.documentElement.dataset.wide = ''
    return () => {
      delete document.documentElement.dataset.wide
    }
  }, [known])

  useEffect(() => {
    if (!known) return
    document.addEventListener('click', stayOnHash)
    return () => document.removeEventListener('click', stayOnHash)
  }, [known])

  // 点名单里的按钮进来的，按钮已经没了：人读到以后焦点给标题
  const personKind = detail ? person?.kind : undefined
  useEffect(() => {
    if (personKind && document.activeElement === document.body) heading.current?.focus()
  }, [personKind, heading])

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

  const summary = result.kind === 'ok' ? verdict(result.todo) : null
  const user = detail && person?.kind === 'ok' ? person.data.user : null
  let title: string | null = summary?.title ?? null
  let sub: ReactNode = summary && <p className={styles.sub}>{summary.sub}</p>
  if (tab === 'users' && !detail) {
    title = text.users
    sub = userList && userList.total > 0 && (
      <p className={styles.sub}>{text.total(userList.total)}</p>
    )
  } else if (detail) {
    // 人还没读到时不画空标题
    title = user
      ? (user.nickname ?? text.noNickname)
      : person?.kind === 'unreachable'
        ? text.unreachable
        : null
    sub = user && (
      <>
        <p className={styles.email}>{user.email}</p>
        <p className={styles.note}>
          {text.registered(day(user.createdAt), user.lastSeenAt && day(user.lastSeenAt))}
        </p>
      </>
    )
  }

  // 页眉和页脚只在确认是所有者以后出现：别人看到的还是裸页
  return (
    <I18nProvider fixed="zh">
      <Shell variant="showcase">
        <div className={`container ${styles.console}`}>
          {result.kind === 'ok' ? (
            <>
              {/* 切换和刷新一直是同一组节点：换标签时焦点不丢 */}
              <div className={styles.head}>
                <div className={styles.headText}>
                  {detail && (
                    <p className={styles.back}>
                      <Link to={{ pathname: '/admin', hash: '#users' }}>{text.backToUsers}</Link>
                    </p>
                  )}
                  {title !== null && (
                    <h1
                      // 换了画面就换一个节点：停在旧标题上的焦点不能跟过去
                      key={detail ? 'detail' : tab}
                      ref={heading}
                      tabIndex={-1}
                      className={styles.title}
                    >
                      {title}
                    </h1>
                  )}
                  {sub}
                </div>
                <div className={styles.controls}>
                  <nav className={styles.segment} aria-label={text.tabs}>
                    {TABS.map((item) => (
                      <Link
                        key={item.tab}
                        to={{ pathname: '/admin', hash: item.hash }}
                        aria-current={item.tab === tab ? 'page' : undefined}
                        onClick={() => setGone(false)}
                      >
                        {item.label}{' '}
                        {item.tab === 'overview' && tab === 'users' && summary!.total > 0 && (
                          <span className={styles.badge}>
                            {summary!.total} <span className={styles.srOnly}>{text.badge}</span>
                          </span>
                        )}
                      </Link>
                    ))}
                  </nav>
                  <button
                    type="button"
                    className={`${form.secondaryButton} ${styles.refresh}`}
                    onClick={refresh}
                  >
                    {text.refresh}
                  </button>
                </div>
              </div>
              {tab === 'overview' && (
                <>
                  <TodoList todo={result.todo} onRetry={retry} />
                  <OverviewView load={api.overview} onLost={lose} version={version} />
                </>
              )}
              {tab === 'users' &&
                (detail ? (
                  <UserView
                    key={detail}
                    id={detail}
                    load={api.user}
                    onGone={leaveGone}
                    onLost={lose}
                    onState={setPerson}
                    version={version}
                  />
                ) : (
                  <UsersView
                    key={page}
                    page={page}
                    load={api.users}
                    cached={userList}
                    returnTo={selected}
                    notice={gone ? text.gone : null}
                    onOpen={open}
                    onLoaded={setUserList}
                    onLost={lose}
                    version={version}
                  />
                ))}
            </>
          ) : (
            <div className={styles.intro}>
              <h1 ref={heading} tabIndex={-1} className={styles.title}>
                {text.mfaTitle}
              </h1>
              <p>{text.mfaBody}</p>
              <a
                className={form.primaryButton}
                href={withNext('/login?mfa=1', `${origins.home}/admin`)}
              >
                {text.mfaLink}
              </a>
            </div>
          )}
        </div>
      </Shell>
    </I18nProvider>
  )
}
