import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { NO_LINKS_DIST } from './support/no-links-dist.ts'
import { expectAccessible } from './support/pages.ts'

// 首个版本发布时的首页：一个链接和二维码都没填
test.use({ siteDist: NO_LINKS_DIST, locale: 'zh-CN' })

/** 一个区块的内容底边到下一个区块标题顶边的距离 */
async function gap(page: Page, above: string, heading: string) {
  const bottom = await page
    .locator(above)
    .evaluate((el) => el.lastElementChild!.getBoundingClientRect().bottom)
  const { y } = (await page.getByRole('heading', { level: 2, name: heading }).boundingBox())!
  return Math.round(y - bottom)
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`自媒体入口 / 一个都没配置（${colorScheme}）`, async ({ page }) => {
    const violations: string[] = []
    page.on('console', (message) => violations.push(message.text()))
    page.on('pageerror', (error) => violations.push(error.message))
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        console.log(`securitypolicyviolation ${event.violatedDirective} ${event.blockedURI}`)
      })
    })
    await page.emulateMedia({ colorScheme, reducedMotion: 'no-preference' })

    for (const [width, space] of [
      [1280, 96],
      [320, 48],
    ]) {
      await page.setViewportSize({ width, height: 720 })
      await page.goto('/', { waitUntil: 'networkidle' })

      await expect(page.locator('h1')).toHaveText('你好，我是 Curry')
      await expect(page.getByRole('img', { name: 'Curry' })).toBeVisible()
      await expect(page.getByRole('heading', { level: 2 })).toHaveText(['最近的文章', '关于我'])
      await expect(page.getByRole('main')).not.toContainText('在这些平台找到我')
      await expect(page.getByRole('button', { name: /^(暂停|继续)$/ })).toHaveCount(0)
      // 连没打开的弹窗也不在页面里
      await expect(page.locator('dialog')).toHaveCount(0)

      // hero、最近的文章、关于我之间各隔一份区块间距，不叠成两份也不贴在一起
      expect(await gap(page, 'main > div:first-of-type', '最近的文章')).toBe(space)
      expect(await gap(page, 'section[aria-labelledby="posts-title"]', '关于我')).toBe(space)

      // 包括页面没有横向滚动条
      await expectAccessible(page, `${width}px`)
    }

    await page.getByRole('button', { name: 'English' }).click()
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Latest posts', 'About me'])
    await expect(page.getByRole('main')).not.toContainText('Find me on')
    await expect(page.getByRole('button', { name: /^(Pause|Play)$/ })).toHaveCount(0)

    expect(violations.filter((m) => /content security policy|securitypolicy/i.test(m))).toEqual([])
  })
}
