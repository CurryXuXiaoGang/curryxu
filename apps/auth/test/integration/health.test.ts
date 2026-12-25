import { connect, createServer, type AddressInfo, type Server } from 'node:net'
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest'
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
