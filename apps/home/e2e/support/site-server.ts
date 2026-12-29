import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createServer } from 'node:https'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import {
  loadDailyRequest,
  loadViewerRequest,
  type Handler,
  type ViewerResponse,
} from '../../edge/load.ts'
import { DAYS, INDEX } from '../../src/features/daily-news/fixtures.ts'
import { createFakeBlog } from './fake-blog.ts'

type Api = (req: IncomingMessage, res: ServerResponse) => void

const ROOT = join(import.meta.dirname, '../..')
const DIST = join(ROOT, 'dist')
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}
// 另外两个站只用来验证跳转落点
const OTHER_SITES = ['mysecretary.curryxu.com', 'blog.curryxu.com']

function selfSigned() {
  const dir = mkdtempSync(join(tmpdir(), 'home-e2e-cert-'))
  const key = join(dir, 'key.pem')
  const cert = join(dir, 'cert.pem')
  try {
    execFileSync(
      'openssl',
      // prettier-ignore
      ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=curryxu.com',
        '-keyout', key, '-out', cert],
      { stdio: 'pipe' },
    )
    return { key: readFileSync(key), cert: readFileSync(cert) }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const unavailable: Api = (_, res) => {
  res.writeHead(503, { 'content-type': TYPES['.json'] })
  res.end(JSON.stringify({ statusCode: 503, message: '服务暂时不可用' }))
}

// aidaily 公开目录里的文件。最后一个模拟被写进了网页内容、还标成网页类型，不在日期列表里
const DAILY_FILES = new Map<string, { type: string; body: string }>(
  [['index', INDEX] as const, ...Object.entries(DAYS)].map(([name, data]) => [
    `/daily/${name}.json`,
    { type: TYPES['.json'], body: JSON.stringify(data) },
  ]),
)
DAILY_FILES.set('/daily/2026-12-20.json', {
  type: TYPES['.html'],
  body: '<!doctype html><title>x</title><script>alert(1)</script>',
})

/** /daily/* 行为：先过函数，再读源。源没有 ListBucket，缺文件是 403 */
function serveDaily(
  req: IncomingMessage,
  res: ServerResponse,
  uri: string,
  handler: Handler,
  dailyHeaders: Record<string, string>,
) {
  const result = handler({ request: { method: req.method ?? 'GET', uri, headers: {} } })
  if ('statusCode' in result) {
    sendGenerated(res, result)
    return
  }
  const file = DAILY_FILES.get(result.uri)
  if (!file) {
    res.writeHead(403, dailyHeaders)
    res.end()
    return
  }
  res.writeHead(200, { ...dailyHeaders, 'content-type': file.type })
  res.end(file.body)
}

function sendGenerated(res: ServerResponse, result: ViewerResponse) {
  res.writeHead(
    result.statusCode,
    Object.fromEntries(Object.entries(result.headers).map(([name, h]) => [name, h.value])),
  )
  res.end(result.body.data)
}

function serveDefault(
  req: IncomingMessage,
  res: ServerResponse,
  uri: string,
  handler: Handler,
  securityHeaders: Record<string, string>,
  dist: string,
) {
  const headers = Object.fromEntries(
    Object.entries(req.headers).map(([name, value]) => [name, { value: String(value) }]),
  )
  const result = handler({ request: { method: req.method ?? 'GET', uri, headers } })
  if ('statusCode' in result) {
    sendGenerated(res, result)
    return
  }
  let body: Buffer
  try {
    body = readFileSync(join(dist, result.uri))
  } catch {
    res.writeHead(404, securityHeaders)
    res.end()
    return
  }
  res.writeHead(200, {
    ...securityHeaders,
    'content-type': TYPES[extname(result.uri)] ?? 'application/octet-stream',
  })
  res.end(body)
}

/** 按线上的分发行为模拟三个站：只监听本机，证书现生成、不落库。 */
export async function startSite({
  port,
  api = unavailable,
  blog = createFakeBlog().handle,
  dist = DIST,
}: {
  port: number
  api?: Api
  /** blog.curryxu.com 的 /api/；缺省是空列表 */
  blog?: Api
  dist?: string
}) {
  const handler = loadViewerRequest()
  const dailyHandler = loadDailyRequest()
  const readHeaders = (file: string): Record<string, string> =>
    JSON.parse(readFileSync(join(ROOT, 'edge', file), 'utf8'))
  const securityHeaders = readHeaders('headers.json')
  const dailyHeaders = readHeaders('daily-headers.json')
  const server = createServer(selfSigned(), (req, res) => {
    const host = req.headers.host?.split(':')[0] ?? ''
    // 先经 URL 归一化，.. 出不了 dist。拼接而不是传 base：// 开头的路径会被当成另一个主机
    const { pathname } = new URL(`https://curryxu.com${req.url ?? '/'}`)
    if (host === 'curryxu.com') {
      if (pathname.startsWith('/api/')) api(req, res)
      else if (pathname.startsWith('/daily/')) {
        serveDaily(req, res, pathname, dailyHandler, dailyHeaders)
      } else serveDefault(req, res, pathname, handler, securityHeaders, dist)
    } else if (host === 'blog.curryxu.com' && pathname.startsWith('/api/')) {
      blog(req, res)
    } else if (OTHER_SITES.includes(host)) {
      res.writeHead(200, { 'content-type': TYPES['.html'] })
      res.end(`<!doctype html><meta charset="UTF-8"><title>${host}</title><h1>${host}</h1>`)
    } else {
      res.writeHead(404)
      res.end()
    }
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
  })
  return {
    port: (server.address() as AddressInfo).port,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
        server.closeAllConnections()
      }),
  }
}
