import { useCallback, useEffect } from 'react'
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
  onState,
  version,
}: {
  id: string
  load: (id: string) => Promise<Result<UserDetail>>
  onGone: () => void
  onLost: (kind: 'mfa_required') => void
  /** 页眉行在外面画：把读到的人交上去 */
  onState: (result: Result<UserDetail> | null) => void
  version: number
}) {
  const query = useCallback(() => load(id), [load, id])
  const [result, reload] = useAdminQuery(query, null, version)
  const kind = result?.kind

  useEffect(() => {
    onState(result)
  }, [result, onState])

  useEffect(() => {
    // 404 可能是账号注销，也可能是自己没资格了：回名单，让名单的回复来分清
    if (kind === 'not_found') onGone()
    if (kind === 'mfa_required') onLost(kind)
  }, [kind, onGone, onLost])

  if (result?.kind === 'unreachable') {
    return (
      <div className={styles.intro}>
        <button
          type="button"
          className={`${form.secondaryButton} ${styles.action}`}
          onClick={reload}
        >
          {text.retry}
        </button>
      </div>
    )
  }
  if (result?.kind !== 'ok') {
    return (
      <Delayed>
        <p role="status">{text.loading}</p>
      </Delayed>
    )
  }

  const { secretary, blog } = result.data
  return (
    <>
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
