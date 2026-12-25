import { AccountEventSender, type SendResult } from './account-event-sender'

export const SEND_TIMEOUT_MS = 5000

// fetch 的网络错误名一律是 TypeError，能区分原因的是 cause.code
function errorName(error: unknown): string {
  if (!(error instanceof Error)) return 'Error'
  const code = (error.cause as { code?: unknown } | undefined)?.code
  return typeof code === 'string' ? code : error.name
}

export class HttpAccountEventSender extends AccountEventSender {
  constructor(private readonly timeoutMs = SEND_TIMEOUT_MS) {
    super()
  }

  async send(url: string, token: string): Promise<SendResult> {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        // 跟随重定向会把令牌交给别的地址
        redirect: 'manual',
        signal: AbortSignal.timeout(this.timeoutMs),
      })
      // 响应体用不上，丢弃以释放连接
      await response.body?.cancel()
      return response.ok ? { ok: true } : { ok: false, httpStatus: response.status }
    } catch (error) {
      // 只带错误码或错误名：结果会进日志，错误文字可能含请求内容
      return { ok: false, errorName: errorName(error) }
    }
  }
}
