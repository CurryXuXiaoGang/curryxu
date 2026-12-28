import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { SITE_PORT } from './support/port.ts'
import { post } from './support/posts.ts'

// Playwright 缺省关掉后退缓存，缺省用的 headless shell 也不做；这个文件换成完整的 Chromium 并打开它。
// 这两项只能整文件换
test.use({
  locale: 'zh-CN',
  channel: 'chromium',
  launchOptions: {
    args: [`--host-resolver-rules=MAP * 127.0.0.1:${SITE_PORT}`, '--no-proxy-server'],
    ignoreDefaultArgs: ['--disable-back-forward-cache'],
  },
})

const region = (page: Page) => page.getByRole('region', { name: '最近的文章' })
const cards = (page: Page) => region(page).getByRole('link')

/** 打开主页，点进第一篇，再按返回；确认页面真的是从后退缓存里恢复的 */
async function leave(page: Page) {
  await page.addInitScript(() => {
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) document.documentElement.dataset.restored = 'yes'
    })
  })
  await page.goto('/')
  await expect(cards(page)).toHaveCount(2)
  await cards(page).first().click()
  await page.waitForURL('https://blog.curryxu.com/posts/p1/')
}

async function back(page: Page) {
  await page.goBack({ waitUntil: 'commit' })
  await expect(page.locator('html')).toHaveAttribute('data-restored', 'yes')
}

test('下线后按返回：答复到达后列表里没有它', async ({ page, blog }) => {
  blog.respond({ items: [post(1), post(2)] })
  await leave(page)
  blog.respond({ items: [post(2)], delayMs: 1500 })
  await back(page)
  // 答复前保留旧内容
  await expect(cards(page)).toHaveCount(2)
  await expect(cards(page)).toHaveCount(1)
  await expect(region(page)).not.toContainText('示例：第 1 篇')
  expect(blog.requests).toHaveLength(2)
})

test('返回时重取失败：换成占位两句', async ({ page, blog }) => {
  blog.respond({ items: [post(1), post(2)] })
  await leave(page)
  blog.respond({ status: 500 })
  await back(page)
  await expect(region(page)).toContainText('文章即将上线')
  await expect(region(page)).toContainText('第一篇写好后，会出现在这里')
  await expect(cards(page)).toHaveCount(0)
})
