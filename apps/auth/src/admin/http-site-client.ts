import { SiteClient, type SiteReply } from './site-client'

export const SITE_TIMEOUT_MS = 5000
const MAX_REPLY_BYTES = 1024 * 1024

// fetch 的网络错误名一律是 TypeError，能区分原因的是 cause.code
function errorName(error: unknown): string {
  if (!(error instanceof Error)) return 'Error'
  const code = (error.cause as { code?: unknown } | undefined)?.code
  return typeof code === 'string' ? code : error.name
}

// 边读边数：按解压后的大小算，超了就不再读
async function readLimited(response: Response): Promise<string | null> {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength
    // 跳出循环会取消这个流
    if (size > MAX_REPLY_BYTES) return null
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export class HttpSiteClient extends SiteClient {
  constructor(private readonly timeoutMs = SITE_TIMEOUT_MS) {
    super()
  }

  get(url: string, token: string): Promise<SiteReply> {
    return this.send(url, token)
  }

  post(url: string, token: string, body: unknown): Promise<SiteReply> {
    return this.send(url, token, JSON.stringify(body))
  }

  private async send(url: string, token: string, body?: string): Promise<SiteReply> {
    try {
      const response = await fetch(url, {
        method: body === undefined ? 'GET' : 'POST',
        body,
        headers: {
          Authorization: `Bearer ${token}`,
          'Accept-Language': 'zh-CN',
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
        },
        // 跟随重定向会把令牌交给别的地址
        redirect: 'manual',
        // 超时同时管读正文
        signal: AbortSignal.timeout(this.timeoutMs),
      })
      if (response.status !== 200) {
        await response.body?.cancel()
        return { ok: false, httpStatus: response.status }
      }
      const text = await readLimited(response)
      if (text === null) return { ok: false, errorName: 'ReplyTooLarge' }
      return { ok: true, body: JSON.parse(text) as unknown }
    } catch (error) {
      // 只带错误名：结果会进日志，错误文字里可能带回复内容
      return { ok: false, errorName: errorName(error) }
    }
  }
}
