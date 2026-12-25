// 上限取 50 分钟而不是 1 小时：卡住告警按 1 小时窗口统计，间隔等于窗口会出现空窗
const MAX_SECONDS = 3000

export function retryDelaySeconds(attempts: number): number {
  return Math.min(30 * 2 ** (attempts - 1), MAX_SECONDS)
}
