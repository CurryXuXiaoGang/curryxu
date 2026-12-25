import type { Server as HttpServer } from 'node:http'
import { connect, createServer, type AddressInfo, type Server } from 'node:net'
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest'
import { captureOutput } from '../capture-output'
import { startTestApp, type TestApp } from './harness'

// 在原先没人监听的端口上起一个到测试库的转发，模拟数据库恢复
async function forwardToDatabase(listenPort: number): Promise<Server> {
  const { host, port } = inject('postgres')
  const server = createServer((client) => {
    const upstream = connect(port, host)
    client.pipe(upstream).pipe(client)
    client.on('error', () => upstream.destroy())
    upstream.on('error', () => client.destroy())
  })
  await new Promise<void>((resolve) => server.listen(listenPort, '127.0.0.1', resolve))
  return server
}

async function unusedPort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  await new Promise((resolve) => server.close(resolve))
  return port
}

describe('健康检查', () => {
  describe('服务与数据库都正常', () => {
    let testApp: TestApp

    beforeAll(async () => {
      testApp = await startTestApp()
    })
    afterAll(async () => {
      await testApp?.close()
    })

    it('正常', async () => {
      await testApp.http.get('/healthz').expect(200)
      await testApp.http.get('/readyz').expect(200)
    })

    // 共用 ALB 的空闲超时是 120 秒：服务端先关空闲连接的话，ALB 复用它时就回 502
    it('空闲连接保持得比 ALB 的 120 秒空闲超时久', () => {
      const server = testApp.app.getHttpServer() as HttpServer
      expect(server.keepAliveTimeout).toBe(125_000)
      expect(server.headersTimeout).toBeGreaterThan(server.keepAliveTimeout)
    })
  })

  describe('连库失败的日志', () => {
    afterAll(() => vi.restoreAllMocks())

    it('数据库不可达：日志带错误类型和错误码，不带错误文字', async () => {
      const port = await unusedPort()
      const output = captureOutput()
      const testApp = await startTestApp({ db: { host: '127.0.0.1', port } })
      try {
        await vi.waitFor(() => expect(output.text()).toContain('database_connect_failed'))
        expect(output.text()).toContain('"errorType":"Error"')
        expect(output.text()).toContain('"code":"ECONNREFUSED"')
        expect(output.text()).not.toContain('connect ECONNREFUSED')
      } finally {
        await testApp.close()
      }
    })
  })

  describe('数据库连接不上', () => {
    let testApp: TestApp
    let dbPort: number
    let forward: Server | undefined

    beforeAll(async () => {
      dbPort = await unusedPort()
      testApp = await startTestApp({ db: { host: '127.0.0.1', port: dbPort } })
    })
    afterAll(async () => {
      await testApp?.close()
      forward?.close()
    })

    it('数据库不可达', async () => {
      await testApp.http.get('/healthz').expect(200)
      await testApp.http.get('/readyz').expect(503)
    })

    it('数据库不可达：恢复后不重启进程就绪', async () => {
      forward = await forwardToDatabase(dbPort)
      await expect
        .poll(async () => (await testApp.http.get('/readyz')).status, {
          timeout: 15_000,
          interval: 200,
        })
        .toBe(200)
    }, 20_000)
  })
})
