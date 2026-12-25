import { vi } from 'vitest'
import type { DataSource } from 'typeorm'

// 并发用例的交错顺序由这里决定，不靠错开发起时间碰运气
const releases: (() => void)[] = []

type AsyncMethod = (...args: unknown[]) => Promise<unknown>

/** 把方法的调用拦在执行之前；reached 在第 arrivals 次调用到达时兑现，release 之后全部放行 */
export function hold<T extends object>(target: T, method: keyof T & string, arrivals = 1) {
  const spied = target as unknown as Record<string, AsyncMethod>
  const original = spied[method].bind(target)
  let release!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  let arrived!: () => void
  const reached = new Promise<void>((resolve) => (arrived = resolve))
  let calls = 0
  const spy = vi.spyOn(spied, method).mockImplementation(async (...args) => {
    calls += 1
    if (calls === arrivals) arrived()
    await released
    return original(...args)
  })
  releases.push(() => {
    release()
    spy.mockRestore()
  })
  return { reached, release }
}

/** afterEach 里调用：用例中途失败时也不留下挂住的请求 */
export function releaseHolds(): void {
  for (const release of releases.splice(0)) release()
}

export async function waitForLockWaiters(dataSource: DataSource, count: number): Promise<void> {
  await vi.waitFor(async () => {
    const waiting = await dataSource.query<unknown[]>(
      `SELECT 1 FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    )
    if (waiting.length !== count) throw new Error(`${waiting.length} 个语句在等锁，应为 ${count}`)
  })
}
