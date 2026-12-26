import { setTimeout as sleep } from 'node:timers/promises'
import { vi } from 'vitest'
import type { DataSource } from 'typeorm'

// 并发用例的交错顺序由这里决定，不靠错开发起时间碰运气。
// 这里的等待不设自己的时限（机器慢时会误报），只受用例超时约束
const cleanups: (() => void)[] = []
let generation = 0

type AsyncMethod = (...args: unknown[]) => Promise<unknown>

function intercept<T extends object>(
  target: T,
  method: keyof T & string,
  arrivals: number,
  gate: Promise<void> | null,
) {
  const spied = target as unknown as Record<string, AsyncMethod>
  const original = spied[method].bind(target)
  let arrived!: () => void
  let abandon!: (reason: Error) => void
  const reached = new Promise<void>((resolve, reject) => {
    arrived = resolve
    abandon = reject
  })
  reached.catch(() => {})
  let calls = 0
  const spy = vi.spyOn(spied, method).mockImplementation((...args) => {
    calls += 1
    // 放行时原方法要在调用处同步执行，所以这里不用 async 函数
    const result = gate ? gate.then(() => original(...args)) : original(...args)
    if (calls === arrivals) arrived()
    return result
  })
  cleanups.push(() => {
    // 还没等到就结束的用例：让它的 await 抛错，finally 里的回滚才执行得到
    abandon(new Error(`${method} 只被调用了 ${calls} 次，应为 ${arrivals}`))
    spy.mockRestore()
  })
  return reached
}

/** 把方法的调用拦在执行之前；reached 在第 arrivals 次调用到达时兑现，release 之后全部放行 */
export function hold<T extends object>(target: T, method: keyof T & string, arrivals = 1) {
  let release!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  const reached = intercept(target, method, arrivals, released)
  cleanups.push(release)
  return { reached, release }
}

/** 不拦截，只在方法第 arrivals 次被调用时兑现 */
export function arrivalsOf<T extends object>(
  target: T,
  method: keyof T & string,
  arrivals: number,
): Promise<void> {
  return intercept(target, method, arrivals, null)
}

/** afterEach 里调用：用例中途失败或超时也不留下挂住的请求、替身和轮询 */
export function releaseHolds(): void {
  generation += 1
  for (const cleanup of cleanups.splice(0)) cleanup()
}

export async function waitForLockWaiters(dataSource: DataSource, count: number): Promise<void> {
  const started = generation
  let waiting = 0
  while (started === generation) {
    const rows = await dataSource.query<unknown[]>(
      `SELECT 1 FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    )
    waiting = rows.length
    if (waiting === count) return
    await sleep(10)
  }
  throw new Error(`用例结束时有 ${waiting} 个语句在等锁，应为 ${count}`)
}
