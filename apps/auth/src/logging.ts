import { ConsoleLogger } from '@nestjs/common'

export const logger = new ConsoleLogger({ json: true })

// 错误文字里可能带邮箱、连接参数或请求内容，所以只留堆栈帧。
// 先按原文切掉消息（它可能有多行、长得像堆栈帧）；对不上就整个不记
function stackFrames({ stack, message }: Error): string | undefined {
  const start = stack?.indexOf(message) ?? -1
  if (!stack || start < 0) return undefined
  return stack
    .slice(start + message.length)
    .split('\n')
    .filter((line) => /^\s+at .+:\d+:\d+\)?$/.test(line))
    .join('\n')
}

export function logFailure(event: string, err: unknown): void {
  if (!(err instanceof Error)) {
    logger.error({ event, errorType: typeof err }, 'Failure')
    return
  }
  const { code, $metadata } = err as { code?: unknown; $metadata?: { requestId?: unknown } }
  logger.error(
    {
      event,
      errorType: err.constructor.name,
      code: typeof code === 'string' ? code : undefined,
      requestId: $metadata?.requestId,
      stack: stackFrames(err),
    },
    'Failure',
  )
}
