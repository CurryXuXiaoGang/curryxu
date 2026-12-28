import { test as base } from '@playwright/test'
import { createFakeAuth, type FakeAuth } from './fake-auth/server.ts'
import { createFakeBlog, type FakeBlog } from './fake-blog.ts'
import { SITE_PORT } from './port.ts'
import { startSite } from './site-server.ts'

export { expect } from '@playwright/test'

type Auth = FakeAuth & {
  /** 拨快假服务的时钟，不用真等 60 秒冷却；每个测试前归零。浏览器自己的时钟不变 */
  advance(ms: number): void
}

type Worker = { site: Auth; siteDist: string | undefined; fakeBlog: FakeBlog }

export const test = base.extend<{ auth: Auth; blog: FakeBlog }, Worker>({
  // 假站点读哪份构建产物；缺省是 dist/
  siteDist: [undefined, { option: true, scope: 'worker' }],
  fakeBlog: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, provide) => provide(createFakeBlog()),
    { scope: 'worker' },
  ],
  site: [
    async ({ siteDist, fakeBlog }, provide) => {
      let offset = 0
      const fake = createFakeAuth({
        // 构建产物用的是缺省线上地址
        origins: {
          home: 'https://curryxu.com',
          secretary: 'https://mysecretary.curryxu.com',
          blog: 'https://blog.curryxu.com',
        },
        cookieDomain: 'curryxu.com',
        secure: true,
        now: () => Date.now() + offset,
      })
      const site = await startSite({
        port: SITE_PORT,
        api: fake.handle,
        blog: fakeBlog.handle,
        dist: siteDist,
      })
      await provide({
        ...fake,
        advance: (ms) => {
          offset += ms
        },
        reset: () => {
          offset = 0
          fake.reset()
        },
      })
      await site.close()
    },
    { scope: 'worker', auto: true },
  ],
  blog: [
    async ({ fakeBlog }, provide) => {
      fakeBlog.reset()
      await provide(fakeBlog)
    },
    { auto: true },
  ],
  auth: [
    async ({ site }, provide) => {
      site.reset()
      await provide(site)
    },
    { auto: true },
  ],
})
