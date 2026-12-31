import type { IncomingHttpHeaders } from 'node:http'
import { request } from 'node:https'
import type { BrowserContext } from '@playwright/test'
import { SITE_PORT } from './port.ts'

const PROXIED = ['curryxu.com', 'blog.curryxu.com']

type Reply = { status: number; headers: Record<string, string>; body: Buffer }

/** 多个 set-cookie 用换行拼起来，Playwright 会拆回多条 */
const flatten = (headers: IncomingHttpHeaders) =>
  Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [
      name,
      Array.isArray(value) ? value.join('\n') : String(value),
    ]),
  )

/** WebKit 不认 host-resolver-rules：拦下请求转给本机假站点，其他域名一律掐掉 */
export async function proxyToFakeSite(context: BrowserContext) {
  await context.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (!PROXIED.includes(url.hostname)) return route.abort()
    const headers = { ...(await req.allHeaders()), host: url.hostname }
    let reply: Reply
    try {
      reply = await new Promise<Reply>((resolve, reject) => {
        request(
          {
            host: '127.0.0.1',
            port: SITE_PORT,
            method: req.method(),
            path: url.pathname + url.search,
            headers,
            rejectUnauthorized: false,
          },
          (res) => {
            const chunks: Buffer[] = []
            res.on('data', (chunk) => chunks.push(chunk))
            res.on('error', reject)
            res.on('end', () =>
              resolve({
                status: res.statusCode!,
                headers: flatten(res.headers),
                body: Buffer.concat(chunks),
              }),
            )
          },
        )
          .on('error', reject)
          .end(req.postDataBuffer() ?? undefined)
      })
    } catch {
      // 假站点关闭时还悬着的请求
      return route.abort()
    }
    // Playwright 会给缺这个头的跨域答复自动补上放行。填一个谁都对不上的值，假博客不给就还是拦
    await route.fulfill({
      ...reply,
      headers: { 'access-control-allow-origin': 'null', ...reply.headers },
    })
  })
}
