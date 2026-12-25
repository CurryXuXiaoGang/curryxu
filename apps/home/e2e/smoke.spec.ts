import { expect, test } from './support/fixtures.ts'

test('主页内容与入口：工程骨架可启动', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText('curryxu')
})
