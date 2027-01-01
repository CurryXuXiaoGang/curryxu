import { useCallback, useEffect, useRef } from 'react'
import { Link } from 'react-router'
import form from '../../components/form/form.module.css'
import { Delayed } from '../../components/Delayed'
import type { Result } from '../../lib/admin-api/client'
import type { Usage, UserDetail } from '../../lib/admin-api/types'
import styles from './admin.module.css'
import { BlockState } from './BlockState'
import { BarList } from './charts/BarList'
import { at, clock, day } from './format'
import { text } from './text'
import { useAdminQuery } from './useAdminQuery'

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={styles.card}>
      <h2 className={styles.cardTitle}>{title}</h2>
      {children}
    </section>
  )
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className={styles.facts}>
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Steps({ steps, truncated }: { steps: Usage['steps']; truncated: boolean }) {
  const days = new Map<string, Usage['steps']>()
  for (const step of steps) {
    const date = day(step.at)
    days.set(date, [...(days.get(date) ?? []), step])
  }
  return (
    <Card title={text.steps}>
      {steps.length === 0 && <p className={styles.note}>{text.noSteps}</p>}
      {[...days].map(([date, list]) => (
        <div key={date}>
          <h3 className={styles.date}>{date}</h3>
          <ol className={styles.steps}>
            {list.map((step, i) => (
              <li key={i}>
                <time dateTime={step.at}>{clock(step.at)}</time>
                <span>{step.text}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
      {truncated && <p className={styles.note}>{text.truncated}</p>}
    </Card>
  )
}

function Secretary({ block, onRetry }: { block: UserDetail['secretary']; onRetry: () => void }) {
  if (block.status !== 'ok') {
    return (
      <Card title={text.secretary}>
        <BlockState status={block.status} onRetry={onRetry} />
      </Card>
    )
  }
  // 关掉使用统计的人只写已关闭，不管接口另外给了什么
  if (block.usage !== 'on') {
    return (
      <Card title={text.secretary}>
        <p>{block.usage === 'off' ? text.off : text.noUsage}</p>
      </Card>
    )
  }
  const { commonHours, platforms, inputs, plugins } = block
  return (
    <>
      <div className={styles.stack} data-pair>
        <BarList
          title={text.actions}
          note={text.appOnly}
          rows={block.actions.map(({ label, count }) => ({ label, value: count }))}
          unit="次"
          empty={text.noActions}
        />
        <Card title={text.habits}>
          <Facts
            rows={[
              [text.commonHours, commonHours.map(text.hour).join('、') || text.noHours],
              [
                text.platforms,
                text.platformCounts(platforms.android, platforms.ios, platforms.web),
              ],
              [text.inputs, text.inputCounts(inputs.text, inputs.voice)],
              [text.daysPerWeek, text.days(block.daysPerWeek)],
              [text.installed, text.plugins(plugins.builtin, plugins.others) || text.noPlugins],
            ]}
          />
        </Card>
      </div>
      <Steps steps={block.steps} truncated={block.stepsTruncated} />
    </>
  )
}

function Blog({ block, onRetry }: { block: UserDetail['blog']; onRetry: () => void }) {
  const times = (list: { at: string }[]) => list.map((x) => at(x.at)).join('\n') || text.none
  return (
    <Card title={text.blog}>
      {block.status !== 'ok' ? (
        <BlockState status={block.status} onRetry={onRetry} />
      ) : (
        <Facts
          rows={[
            [text.penName, block.penName ?? text.noPenName],
            [text.publicPosts, text.posts(block.publishedPosts)],
            [text.likes, text.times(block.likesAndFavorites)],
            [text.publishedAt, times(block.published)],
            [text.pendingAt, times(block.pending)],
          ]}
        />
      )}
    </Card>
  )
}

export function UserView({
  id,
  load,
  onGone,
  onLost,
}: {
  id: string
  load: (id: string) => Promise<Result<UserDetail>>
  onGone: () => void
  onLost: (kind: 'mfa_required') => void
}) {
  const query = useCallback(() => load(id), [load, id])
  const [result, reload] = useAdminQuery(query)
  const heading = useRef<HTMLHeadingElement>(null)
  const kind = result?.kind

  useEffect(() => {
    // 404 可能是账号注销，也可能是自己没资格了：回名单，让名单的回复来分清
    if (kind === 'not_found') onGone()
    if (kind === 'mfa_required') onLost(kind)
  }, [kind, onGone, onLost])

  // 点名单里的按钮进来的，按钮已经没了：焦点给标题
  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus()
  }, [kind])

  const back = (
    <p>
      <Link to={{ pathname: '/admin', hash: '#users' }}>{text.backToUsers}</Link>
    </p>
  )

  if (result?.kind === 'unreachable') {
    return (
      <div className={styles.intro}>
        {back}
        <h1 ref={heading} tabIndex={-1} className={styles.title}>
          {text.unreachable}
        </h1>
        <button type="button" className={form.secondaryButton} onClick={reload}>
          {text.retry}
        </button>
      </div>
    )
  }
  if (result?.kind !== 'ok') {
    return (
      <>
        {back}
        <Delayed>
          <p role="status">{text.loading}</p>
        </Delayed>
      </>
    )
  }

  const { user, secretary, blog } = result.data
  return (
    <>
      {back}
      <div className={styles.identity}>
        <h1 ref={heading} tabIndex={-1} className={styles.title}>
          {user.nickname ?? text.noNickname}
        </h1>
        <p className={styles.email}>{user.email}</p>
        <p className={styles.note}>
          {text.registered(day(user.createdAt), user.lastSeenAt && day(user.lastSeenAt))}
        </p>
      </div>
      {/* 顺序即画面顺序：宽屏时分列 */}
      <div className={styles.profile}>
        <Secretary block={secretary} onRetry={reload} />
        <Blog block={blog} onRetry={reload} />
      </div>
      {secretary.status === 'ok' && secretary.usage === 'on' && (
        <p className={styles.box}>{text.userNote}</p>
      )}
    </>
  )
}
