import { test as base } from '@playwright/test'
import { SITE_PORT } from './port.ts'
import { startSite } from './site-server.ts'

export { expect } from '@playwright/test'

export const test = base.extend<object, { site: void }>({
  site: [
    // Playwright 要求第一个参数写成解构
    async ({}, provide) => {
      const site = await startSite({ port: SITE_PORT })
      await provide()
      await site.close()
    },
    { scope: 'worker', auto: true },
  ],
})
