// @vitest-environment node
import { request } from 'node:https'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startSite } from './site-server.ts'

let site: Awaited<ReturnType<typeof startSite>>

beforeAll(async () => {
  site = await startSite({ port: 0 })
})
afterAll(() => site.close())

// 不用 fetch：它会把 //login 这样的路径改掉，也不能改 Host
function get(path: string) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    request(
      {
        host: '127.0.0.1',
        port: site.port,
        path,
        headers: { host: 'curryxu.com' },
        rejectUnauthorized: false,
      },
      (res) => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (chunk: string) => (body += chunk))
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }))
      },
    )
      .on('error', reject)
      .end()
  })
}

describe('地址可直接打开：假站点按路径处理双斜杠', () => {
  it('地址可直接打开：//login 是不存在的地址，返回 404', async () => {
    const response = await get('//login')
    expect(response.status).toBe(404)
    expect(response.body).toContain('页面不存在')
  })

  it('地址可直接打开：/index.html 返回 404', async () => {
    const response = await get('/index.html')
    expect(response.status).toBe(404)
    expect(response.body).toContain('页面不存在')
  })

  // 路径改写函数把 // 当作带尾斜杠的 /，假站点跟它一致
  it('地址可直接打开：// 与 / 的结果相同', async () => {
    expect(await get('//')).toEqual(await get('/'))
  })
})
