// @vitest-environment node
import type { IncomingHttpHeaders } from 'node:http'
import { request } from 'node:https'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import dailyHeaders from '../../edge/daily-headers.json' with { type: 'json' }
import { DAYS, INDEX } from '../../src/features/daily-news/fixtures.ts'
import { createFakeBlog } from './fake-blog.ts'
import { startSite } from './site-server.ts'

let site: Awaited<ReturnType<typeof startSite>>

beforeAll(async () => {
  site = await startSite({ port: 0 })
})
afterAll(() => site.close())

// 不用 fetch：它会把 //login 这样的路径改掉，也不能改 Host
function get(
  path: string,
  host = 'curryxu.com',
  extra: Record<string, string> = {},
  port = site.port,
) {
  return new Promise<{ status: number; headers: IncomingHttpHeaders; body: string }>(
    (resolve, reject) => {
      request(
        {
          host: '127.0.0.1',
          port,
          path,
          headers: { host, ...extra },
          rejectUnauthorized: false,
        },
        (res) => {
          let body = ''
          res.setEncoding('utf8')
          res.on('data', (chunk: string) => (body += chunk))
          res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }))
        },
      )
        .on('error', reject)
        .end()
    },
  )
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
    const [doubled, single] = [await get('//'), await get('/')]
    expect([doubled.status, doubled.body]).toEqual([single.status, single.body])
  })
})

describe('早报数据不可当网页打开：假站点按线上分发模拟 /daily/*', () => {
  const expected = Object.fromEntries(
    Object.entries(dailyHeaders).map(([name, value]) => [name.toLowerCase(), value]),
  )

  it('早报数据不可当网页打开：日期列表带全部安全头', async () => {
    const response = await get('/daily/index.json')
    expect(response.status).toBe(200)
    expect(response.headers).toMatchObject(expected)
    expect(response.headers['content-type']).toContain('application/json')
    expect(JSON.parse(response.body)).toEqual(INDEX)
  })

  it('早报公开阅读：某日早报就是编造数据', async () => {
    const response = await get('/daily/2026-12-27.json')
    expect(response.status).toBe(200)
    expect(response.headers).toMatchObject(expected)
    expect(JSON.parse(response.body)).toEqual(DAYS['2026-12-27'])
  })

  it('早报数据不可当网页打开 / 被写入了网页内容：源标成网页也带同样的头', async () => {
    const response = await get('/daily/2026-12-20.json')
    expect(response.status).toBe(200)
    expect(response.headers).toMatchObject(expected)
    expect(response.headers['content-type']).toContain('text/html')
    expect(response.body).toContain('<script>')
    expect(INDEX.dates).not.toContain('2026-12-20')
  })

  it.each(['/daily/x.html', '/daily/x.js', '/daily/sub/index.json'])(
    '早报数据不可当网页打开 / 其他文件名：%s 返回 404',
    async (path) => {
      expect((await get(path)).status).toBe(404)
    },
  )

  it.each(['/daily/2026-12-19.json', '/daily/constructor.json'])(
    '缺期与当天未发布：%s 不返回内容',
    async (path) => {
      const response = await get(path)
      expect(response.status).toBe(path.includes('constructor') ? 404 : 403)
    },
  )
})

describe('向博客取文章：假站点缺省代博客作答，请求不出本机', () => {
  const list = (origin: string) => get('/api/v1/posts?page_size=3', 'blog.curryxu.com', { origin })

  it('主页来的请求得到空列表和跨域头', async () => {
    const response = await list('https://curryxu.com')
    expect(response.status).toBe(200)
    expect(JSON.parse(response.body)).toEqual({ items: [], page: 1, pageSize: 3, total: 0 })
    expect(response.headers).toMatchObject({
      'access-control-allow-origin': 'https://curryxu.com',
      'cache-control': 'no-cache',
      vary: 'Origin',
    })
  })

  it('别的来源没有跨域头', async () => {
    const response = await list('https://evil.test')
    expect(response.headers).not.toHaveProperty('access-control-allow-origin')
  })

  it('可以让假博客不给跨域头，模拟浏览器拦下', async () => {
    const blog = createFakeBlog()
    blog.respond({ cors: false })
    const other = await startSite({ port: 0, blog: blog.handle })
    const response = await get(
      '/api/v1/posts',
      'blog.curryxu.com',
      { origin: 'https://curryxu.com' },
      other.port,
    )
    await other.close()
    expect(response.status).toBe(200)
    expect(response.headers).not.toHaveProperty('access-control-allow-origin')
  })

  it('博客的其他页面仍是占位页', async () => {
    const response = await get('/posts/a/', 'blog.curryxu.com')
    expect(response.body).toContain('<h1>blog.curryxu.com</h1>')
  })
})
