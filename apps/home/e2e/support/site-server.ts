import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createServer } from 'node:https'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { loadViewerRequest, type Handler } from '../../edge/load.ts'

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
    res.writeHead(
      result.statusCode,
      Object.fromEntries(Object.entries(result.headers).map(([name, h]) => [name, h.value])),
    )
    res.end(result.body.data)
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
  dist = DIST,
}: {
  port: number
  api?: Api
  dist?: string
}) {
  const handler = loadViewerRequest()
  const securityHeaders: Record<string, string> = JSON.parse(
    readFileSync(join(ROOT, 'edge/headers.json'), 'utf8'),
  )
  const server = createServer(selfSigned(), (req, res) => {
    const host = req.headers.host?.split(':')[0] ?? ''
    // 先经 URL 归一化，.. 出不了 dist。拼接而不是传 base：// 开头的路径会被当成另一个主机
    const { pathname } = new URL(`https://curryxu.com${req.url ?? '/'}`)
    if (host === 'curryxu.com') {
      if (pathname.startsWith('/api/')) api(req, res)
      else serveDefault(req, res, pathname, handler, securityHeaders, dist)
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
