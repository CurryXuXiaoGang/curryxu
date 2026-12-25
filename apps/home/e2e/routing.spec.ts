import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from './support/fixtures.ts'

test.use({ locale: 'zh-CN' })

test('地址可直接打开：直接打开和刷新登录页', async ({ page }) => {
  const first = await page.goto('/login')
  expect(first?.status()).toBe(200)
  await expect(page.locator('h1')).toHaveText('登录')

  await expect(page).toHaveTitle('登录 - curryxu')

  const second = await page.reload()
  expect(second?.status()).toBe(200)
  await expect(page.locator('h1')).toHaveText('登录')
})

test('地址可直接打开：不存在的地址', async ({ page }) => {
  const response = await page.goto('/no-such-page')
  expect(response?.status()).toBe(404)
  await expect(page.locator('h1')).toHaveText('页面不存在')
  await expect(page.getByRole('link', { name: '回到主页' })).toHaveAttribute('href', '/')
})

test('地址可直接打开：直接请求 /index.html 也是不存在的地址', async ({ page }) => {
  const response = await page.goto('/index.html')
  expect(response?.status()).toBe(404)
  await expect(page.locator('h1')).toHaveText('页面不存在')
})

test('地址可直接打开：页面响应带安全头', async ({ page }) => {
  const headers: Record<string, string> = JSON.parse(
    readFileSync(join(import.meta.dirname, '../edge/headers.json'), 'utf8'),
  )
  const response = await page.goto('/')
  expect(response?.headers()['content-security-policy']).toBe(headers['Content-Security-Policy'])
})
