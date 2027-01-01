// 北京时间没有夏令时，固定偏移就够
const BEIJING_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export interface Range {
  /** 首尾两天的北京日期，都含 */
  from: string
  to: string
  /** 对应的时刻区间，含 start 不含 end */
  start: Date
  end: Date
}

// 到昨天为止的 days 个北京日历日
export function range(now: Date, days: number): Range {
  // 下面两个量都是「北京时间的墙上时刻当 UTC 看」
  const today = Math.floor((now.getTime() + BEIJING_MS) / DAY_MS) * DAY_MS
  const first = today - days * DAY_MS
  const date = (wall: number) => new Date(wall).toISOString().slice(0, 10)
  return {
    from: date(first),
    to: date(today - DAY_MS),
    start: new Date(first - BEIJING_MS),
    end: new Date(today - BEIJING_MS),
  }
}
