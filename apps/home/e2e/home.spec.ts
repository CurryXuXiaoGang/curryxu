import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'

const ENTRIES = [
  ['博客', 'https://blog.curryxu.com'],
  ['我的秘书', 'https://mysecretary.curryxu.com'],
  ['账号', '/account'],
] as const

const ENTRIES_EN = [
  ['Blog', 'https://blog.curryxu.com'],
  ['mysecretary', 'https://mysecretary.curryxu.com'],
  ['Account', '/account'],
] as const

async function expectEntries(page: Page, entries: typeof ENTRIES | typeof ENTRIES_EN = ENTRIES) {
  await expect(page.locator('h1')).toHaveText('curryxu')
  for (const [name, href] of entries) {
    await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', href)
  }
}

test.describe('主页内容与入口', () => {
  test.use({ locale: 'en-US' })

  test('主页内容与入口：英文浏览器看到英文主页', async ({ page }) => {
    await page.goto('/')
    await expectEntries(page, ENTRIES_EN)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })
})

test.describe('主页不需要登录', () => {
  test.use({ locale: 'zh-CN' })

  test('主页不需要登录：认证服务不可用时主页照常', async ({ page }) => {
    const apiRequests: string[] = []
    await page.route('**/api/**', (route) => route.fulfill({ status: 500 }))
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api')) apiRequests.push(request.url())
    })

    await page.goto('/', { waitUntil: 'networkidle' })

    await expectEntries(page)
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(apiRequests).toEqual([])
  })

  test('主页不需要登录：已登录时内容相同', async ({ page, context }) => {
    await page.goto('/')
    await expectEntries(page)
    const anonymous = await page.locator('main').innerText()

    await context.addCookies(
      ['cx_access', 'cx_refresh'].map((name) => ({
        name,
        value: 'signed-in',
        domain: 'curryxu.com',
        path: '/',
        secure: true,
        httpOnly: true,
      })),
    )
    await page.reload()

    await expectEntries(page)
    expect(await page.locator('main').innerText()).toBe(anonymous)
  })
})

test.describe('外观与小屏可访问', () => {
  test.use({ locale: 'zh-CN' })

  for (const [scheme, background] of [
    ['light', 'rgb(247, 248, 248)'],
    ['dark', 'rgb(15, 16, 17)'],
  ] as const) {
    test(`外观与小屏可访问：两种外观的检查（${scheme}）`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      for (const path of ['/', '/no-such-page']) {
        await page.goto(path)
        await expect(page.locator('h1')).toBeVisible()
        // 主页的底色在 html 上，404 页在 body 上
        const painted = await page.evaluate(() => {
          const body = getComputedStyle(document.body).backgroundColor
          return body === 'rgba(0, 0, 0, 0)'
            ? getComputedStyle(document.documentElement).backgroundColor
            : body
        })
        expect(painted, path).toBe(background)
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(
          violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
          path,
        ).toEqual([])
      }
    })
  }

  test('外观与小屏可访问：小屏与键盘', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('/')
    await expectEntries(page)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true)

    const reached: string[] = []
    // 跳到正文、站名、三个入口
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab')
      const focused = page.locator(':focus')
      await expect(focused).toHaveCSS('outline-style', 'solid')
      await expect(focused).toHaveCSS('outline-width', '2px')
      reached.push((await focused.innerText()).trim())
    }
    expect(reached).toEqual(['跳到正文', 'curryxu', '博客', '我的秘书', '账号'])
  })
})
