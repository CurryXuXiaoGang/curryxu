import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { recordOutput } from './support/pages.ts'

const SVG = 'link[rel="icon"][type="image/svg+xml"]'

/** 无界面浏览器不会自己取图标；<img> 和图标一样受 img-src 约束 */
function loadImage(page: Page, selector: string) {
  return page.locator(selector).evaluate(
    (link: HTMLLinkElement) =>
      new Promise<number>((resolve) => {
        const image = new Image()
        image.onload = () => resolve(image.naturalWidth)
        image.onerror = () => resolve(0)
        image.src = link.href
      }),
  )
}

test('网站图标：页面声明的图标能取到', async ({ page }) => {
  const seen = await recordOutput(page)
  await page.goto('/')
  expect(await loadImage(page, SVG)).toBeGreaterThan(0)
  expect(await loadImage(page, 'link[rel="apple-touch-icon"]')).toBe(180)
  expect(seen.filter((line) => line.includes('securitypolicyviolation'))).toEqual([])
})

test('网站图标：固定地址的图标', async ({ page }) => {
  const response = await page.goto('/favicon.ico')
  expect(response?.status()).toBe(200)
  expect(response?.headers()['content-type']).toBe('image/x-icon')
})

test('网站图标：页面不存在时主屏幕图按固定地址取得到', async ({ page }) => {
  const response = await page.goto('/apple-touch-icon.png')
  expect(response?.status()).toBe(200)
  expect(response?.headers()['content-type']).toBe('image/png')
})

test('网站图标：不存在的地址与后台地址图标相同', async ({ page }) => {
  // 后台地址声明带哈希的 SVG；边缘的 404 页什么都不声明，浏览器取 /favicon.ico（同一图案）
  await page.goto('/admin')
  await expect(page.locator(SVG)).toHaveCount(1)
  await page.goto('/no-such-page')
  await expect(page.locator('link[rel*="icon"]')).toHaveCount(0)
})
