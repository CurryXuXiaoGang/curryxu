const STUCK_AFTER_SECONDS = 3600

type StuckEvent = { id: string; target: string; attempts: number; createdAt: Date }
type Failure = { httpStatus: number } | { errorName: string }

// 直接写 stdout：经 Nest 日志器字段会嵌在 message 下，告警按顶层 event 匹配不到
export function logStuck(event: StuckEvent, failure: Failure, now: Date): void {
  const ageSeconds = Math.floor((now.getTime() - event.createdAt.getTime()) / 1000)
  if (ageSeconds <= STUCK_AFTER_SECONDS) return
  // 逐个挑字段：传进来的对象带用户编号等，不能整个展开
  const entry = {
    level: 'error',
    timestamp: now.toISOString(),
    event: 'account_event_stuck',
    eventId: event.id,
    target: event.target,
    attempts: event.attempts,
    ageSeconds,
    ...('httpStatus' in failure
      ? { httpStatus: failure.httpStatus }
      : { errorName: failure.errorName }),
  }
  process.stdout.write(`${JSON.stringify(entry)}\n`)
}
