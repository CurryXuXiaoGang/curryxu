import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  HttpAccountEventSender,
  SEND_TIMEOUT_MS,
} from '../../src/account-events/http-account-event-sender'

interface Received {
  method?: string
  path?: string
  headers: IncomingHttpHeaders
  bodyBytes: number
}

let server: Server
let base: string
let received: Received[] = []

async function listen(target: Server): Promise<string> {
  await new Promise<void>((resolve) => target.listen(0, '127.0.0.1', resolve))
  return `http://127.0.0.1:${(target.address() as AddressInfo).port}`
}

function close(target: Server): Promise<void> {
  target.closeAllConnections()
  return new Promise((resolve) => target.close(() => resolve()))
}

// 路径即要返回的状态码；/silent 永不响应
beforeAll(async () => {
  server = createServer((req, res) => {
    let bodyBytes = 0
    req.on('data', (chunk: Buffer) => (bodyBytes += chunk.length))
    req.on('end', () => {
      received.push({ method: req.method, path: req.url, headers: req.headers, bodyBytes })
      if (req.url === '/silent') return
      const status = Number(req.url?.slice(1))
      res.writeHead(status, status === 302 ? { Location: '/200' } : {})
      res.end()
    })
  })
  base = await listen(server)
})
afterAll(async () => {
  await close(server)
})
beforeEach(() => {
  received = []
})

describe('注销通知不丢失', () => {
  const sender = new HttpAccountEventSender()

  it.each([200, 204])('注销通知不丢失：状态码 %i 算成功', async (status) => {
    expect(await sender.send(`${base}/${status}`, 'the-token')).toEqual({ ok: true })

    expect(received).toHaveLength(1)
    expect(received[0]).toMatchObject({ method: 'POST', bodyBytes: 0 })
    expect(received[0].headers.authorization).toBe('Bearer the-token')
  })

  it.each([302, 404, 500])(
    '注销通知不丢失：重定向和超时算失败，状态码 %i 且不跟随',
    async (status) => {
      expect(await sender.send(`${base}/${status}`, 'the-token')).toEqual({
        ok: false,
        httpStatus: status,
      })

      expect(received.map((request) => request.path)).toEqual([`/${status}`])
    },
  )

  it('注销通知不丢失：重定向和超时算失败，超时不响应', async () => {
    const result = await new HttpAccountEventSender(200).send(`${base}/silent`, 'the-token')

    expect(result).toEqual({ ok: false, errorName: 'TimeoutError' })
  })

  it('注销通知不丢失：重定向和超时算失败，端口无人监听', async () => {
    const closed = createServer()
    const url = await listen(closed)
    await close(closed)

    const result = await sender.send(url, 'the-token')

    expect(result).toEqual({ ok: false, errorName: 'ECONNREFUSED' })
  })

  it('注销通知不丢失：重定向和超时算失败，默认超时 5 秒', () => {
    expect(SEND_TIMEOUT_MS).toBe(5000)
  })
})
