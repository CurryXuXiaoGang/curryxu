import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from 'node:http'

/** 缺省：200、items 为空、带跨域头 */
export type Reply = {
  items?: unknown[]
  status?: number
  /** 给了就原样返回它，不返回列表 */
  raw?: { type: string; body: string }
  delayMs?: number
  /** 一直不答复 */
  hang?: boolean
  /** false 时不给跨域头，浏览器会拦下答复 */
  cors?: boolean
}

/** 按请求里的 language 和 author 决定答什么 */
export type Responder = Reply | ((language: string | null, author: string | null) => Reply)

export type FakeBlog = {
  handle(req: IncomingMessage, res: ServerResponse): void
  requests: { method: string; url: string; headers: IncomingHttpHeaders }[]
  respond(next: Responder): void
  reset(): void
}

/** 只认主页这一个来源，与线上博客一样 */
const ALLOWED_ORIGIN = 'https://curryxu.com'

export function createFakeBlog(): FakeBlog {
  let reply: Responder = {}
  const requests: FakeBlog['requests'] = []
  const timers = new Set<NodeJS.Timeout>()

  function send(req: IncomingMessage, res: ServerResponse, answer: Reply) {
    const headers: Record<string, string> = { 'cache-control': 'no-cache', vary: 'Origin' }
    if (answer.cors !== false && req.headers.origin === ALLOWED_ORIGIN) {
      headers['access-control-allow-origin'] = ALLOWED_ORIGIN
    }
    const items = answer.items ?? []
    const { type, body } = answer.raw ?? {
      type: 'application/json; charset=utf-8',
      body: JSON.stringify({ items, page: 1, pageSize: 3, total: items.length }),
    }
    res.writeHead(answer.status ?? 200, { ...headers, 'content-type': type })
    res.end(body)
  }

  return {
    requests,
    handle(req, res) {
      requests.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers })
      const query = new URL(req.url ?? '', ALLOWED_ORIGIN).searchParams
      const answer =
        typeof reply === 'function' ? reply(query.get('language'), query.get('author')) : reply
      if (answer.hang) return
      if (!answer.delayMs) return send(req, res, answer)
      const timer = setTimeout(() => {
        timers.delete(timer)
        send(req, res, answer)
      }, answer.delayMs)
      timers.add(timer)
    },
    respond(next) {
      reply = next
    },
    reset() {
      reply = {}
      requests.length = 0
      timers.forEach(clearTimeout)
      timers.clear()
    },
  }
}
