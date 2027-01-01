import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { HttpSiteClient } from '../../src/admin/http-site-client'

const MB = 1024 * 1024
type Handler = (req: IncomingMessage, res: ServerResponse) => void

const seen: IncomingMessage[] = []
let handler: Handler
let server: Server
let base: string

beforeAll(async () => {
  server = createServer((req, res) => {
    seen.push(req)
    handler(req, res)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  server.closeAllConnections()
  server.close()
})

function ask(next: Handler, timeoutMs = 2000) {
  seen.length = 0
  handler = next
  return new HttpSiteClient(timeoutMs).get(`${base}/todo`, 'the-token')
}

const reply = (status: number, body: string | Buffer, headers = {}): Handler => {
  return (_req, res) => {
    res.writeHead(status, headers)
    res.end(body)
  }
}

describe('向子站取数', () => {
  it('只带令牌和语言，不带 Cookie', async () => {
    expect(await ask(reply(200, '{"a":1}'))).toEqual({ ok: true, body: { a: 1 } })
    const [req] = seen
    expect(req.method).toBe('GET')
    expect(req.headers.authorization).toBe('Bearer the-token')
    expect(req.headers['accept-language']).toBe('zh-CN')
    expect(req.headers.cookie).toBeUndefined()
    expect(req.headers.origin).toBeUndefined()
  })

  it.each([201, 204, 401, 403, 404, 500, 503])('%i 不算成功，只带状态码', async (status) => {
    expect(await ask(reply(status, 'secret text'))).toEqual({ ok: false, httpStatus: status })
  })

  it.each([301, 302, 307, 308])('%i 不跟随：令牌不交给别的地址', async (status) => {
    const result = await ask((req, res) => {
      if (req.url === '/elsewhere') return res.end('{}')
      res.writeHead(status, { Location: '/elsewhere' })
      res.end()
    })
    expect(result).toEqual({ ok: false, httpStatus: status })
    expect(seen.map((req) => req.url)).toEqual(['/todo'])
  })

  it('不是 JSON', async () => {
    expect(await ask(reply(200, '<script>alert(1)</script>'))).toEqual({
      ok: false,
      errorName: 'SyntaxError',
    })
  })

  it('超过 1 MB', async () => {
    const big = JSON.stringify({ a: 'x'.repeat(MB) })
    expect(await ask(reply(200, big))).toEqual({ ok: false, errorName: 'ReplyTooLarge' })
  })

  it('压缩后很小、解开超过 1 MB 的也拒收', async () => {
    const bomb = gzipSync(JSON.stringify({ a: 'x'.repeat(8 * MB) }))
    expect(bomb.length).toBeLessThan(MB)
    expect(await ask(reply(200, bomb, { 'Content-Encoding': 'gzip' }))).toEqual({
      ok: false,
      errorName: 'ReplyTooLarge',
    })
  })

  it('没完没了的正文读到上限就断开', async () => {
    const result = await ask((_req, res) => {
      res.writeHead(200)
      const chunk = 'x'.repeat(64 * 1024)
      const pump = () => {
        while (!res.destroyed && res.write(chunk));
      }
      res.on('drain', pump)
      pump()
    })
    expect(result).toEqual({ ok: false, errorName: 'ReplyTooLarge' })
  })

  it('刚好 1 MB 收下', async () => {
    const body = JSON.stringify('x'.repeat(MB - 2))
    expect(Buffer.byteLength(body)).toBe(MB)
    expect(await ask(reply(200, body))).toMatchObject({ ok: true })
  })

  it.each<[string, Handler]>([
    ['迟迟不应答', () => {}],
    [
      '正文只发一半',
      (_req, res) => {
        res.writeHead(200)
        res.write('{"a":')
      },
    ],
  ])('超时：%s', async (_name, next) => {
    expect(await ask(next, 100)).toEqual({ ok: false, errorName: 'TimeoutError' })
  })

  it('连不上', async () => {
    // 占一个端口再放掉，保证没人在听
    const closed = createServer()
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve))
    const { port } = closed.address() as AddressInfo
    await new Promise((resolve) => closed.close(resolve))
    const result = await new HttpSiteClient().get(`http://127.0.0.1:${port}/todo`, 't')
    expect(result).toEqual({ ok: false, errorName: 'ECONNREFUSED' })
  })
})

describe('带正文问子站', () => {
  function post(next: Handler, timeoutMs = 2000) {
    seen.length = 0
    handler = next
    return new HttpSiteClient(timeoutMs).post(`${base}/users`, 'the-token', { ids: ['1', '2'] })
  }

  it('POST，JSON 正文，带的头和 GET 一样多一个 Content-Type', async () => {
    let body = ''
    const result = await post((req, res) => {
      req.on('data', (chunk) => (body += chunk))
      req.on('end', () => res.end('{"users":{}}'))
    })
    expect(result).toEqual({ ok: true, body: { users: {} } })
    const [req] = seen
    expect(req.method).toBe('POST')
    expect(req.url).toBe('/users')
    expect(req.headers['content-type']).toBe('application/json')
    expect(req.headers.authorization).toBe('Bearer the-token')
    expect(req.headers['accept-language']).toBe('zh-CN')
    expect(req.headers.cookie).toBeUndefined()
    expect(JSON.parse(body)).toEqual({ ids: ['1', '2'] })
  })

  it('302 不跟随', async () => {
    const result = await post((_req, res) => {
      res.writeHead(302, { Location: '/elsewhere' })
      res.end()
    })
    expect(result).toEqual({ ok: false, httpStatus: 302 })
    expect(seen.map((req) => req.url)).toEqual(['/users'])
  })

  it('超过 1 MB', async () => {
    const big = JSON.stringify({ a: 'x'.repeat(MB) })
    expect(await post(reply(200, big))).toEqual({ ok: false, errorName: 'ReplyTooLarge' })
  })

  it('超时', async () => {
    expect(await post(() => {}, 100)).toEqual({ ok: false, errorName: 'TimeoutError' })
  })
})
