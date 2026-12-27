/** 按设备本地日期算的、自 2011 年 7 月起的整年数 */
export function yearsSince(now: Date): number {
  return now.getFullYear() - 2011 - (now.getMonth() < 6 ? 1 : 0)
}
