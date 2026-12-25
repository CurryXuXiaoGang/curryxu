const KEY = 'cx.autojump'
const WINDOW_MS = 30_000

type Jump = [target: string, at: number]

function isJump(value: unknown): value is Jump {
  return Array.isArray(value) && typeof value[0] === 'string' && typeof value[1] === 'number'
}

function read(storage: Storage): Jump[] {
  const value: unknown = JSON.parse(storage.getItem(KEY) ?? '[]')
  return Array.isArray(value) ? value.filter(isJump) : []
}

/** 对方站反复跳回登录页时的兜底：同一标签页 30 秒内，同一去向只自动跳一次 */
export function createJumpGuard(storage: Storage | null, now: () => number = Date.now) {
  return {
    allow(target: string): boolean {
      const time = now()
      let recent: Jump[] = []
      try {
        if (storage) recent = read(storage).filter(([, at]) => Math.abs(time - at) < WINDOW_MS)
      } catch {
        // 存储被禁用或内容损坏：当作没有记录
      }
      if (recent.some(([jumped]) => jumped === target)) return false
      try {
        storage?.setItem(KEY, JSON.stringify([...recent, [target, time]]))
      } catch {
        // 记不下来也不能挡住正常登录
      }
      return true
    },
  }
}

/** 浏览器禁用存储时，读 window.sessionStorage 本身就会抛异常 */
export function getSessionStorage(): Storage | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}
