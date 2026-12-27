import { expect, test } from './support/fixtures.ts'
import { expectAccessible } from './support/pages.ts'

test.use({ locale: 'zh-CN' })

test('下载入口 / 从导航进入下载页', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await page.getByRole('button', { name: '下载' }).click()
  await page.getByRole('banner').locator('a[href="/download"]').click()
  await expect(page).toHaveURL('https://curryxu.com/download')
  await expect(page.locator('h1')).toHaveText('我的秘书')
})

test('地址可直接打开：直接打开下载页', async ({ page }) => {
  const first = await page.goto('/download')
  expect(first?.status()).toBe(200)
  await expect(page).toHaveTitle('我的秘书 - curryxu')
  await expect(page.locator('h1')).toHaveText('我的秘书')

  const second = await page.reload()
  expect(second?.status()).toBe(200)
  await expect(page).toHaveTitle('我的秘书 - curryxu')
})

test('下载页内容 / 标题字号', async ({ page }) => {
  for (const [width, size] of [
    [1280, '56px'],
    [375, '36px'],
  ] as const) {
    await page.setViewportSize({ width, height: 720 })
    await page.goto('/download')
    await expect(page.locator('h1')).toHaveCSS('font-size', size)
    await expect(page.locator('h1')).toHaveCSS('font-weight', '600')
  }
})

test('外观与小屏可访问：下载页两种外观、图标与 320px', async ({ page }) => {
  for (const [colorScheme, background, panel] of [
    ['light', 'rgb(255, 255, 255)', 'rgb(243, 244, 245)'],
    ['dark', 'rgb(15, 16, 17)', 'rgb(35, 36, 39)'],
  ] as const) {
    await page.emulateMedia({ colorScheme })
    await page.goto('/download')
    const steps = page.getByRole('region', { name: '怎么安装' })
    await expect(page.locator('html')).toHaveCSS('background-color', background)
    await expect(steps).toHaveCSS('background-color', panel)
    await expect(steps).toHaveCSS('border-radius', '20px')
    await expectAccessible(page, colorScheme)
  }
  // 图标加载成功（CSP 只放行同源图片）
  await expect(page.locator('main img')).toHaveJSProperty('naturalWidth', 192)

  await page.setViewportSize({ width: 320, height: 720 })
  for (const root of ['16px', '32px']) {
    await page.goto('/download')
    await page.locator('html').evaluate((el, size) => (el.style.fontSize = size), root)
    await expectAccessible(page, `320px ${root}`)
  }
})
