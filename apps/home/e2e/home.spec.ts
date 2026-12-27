import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { expectAccessible } from './support/pages.ts'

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

async function expectHeader(page: Page, entries: typeof ENTRIES | typeof ENTRIES_EN = ENTRIES) {
  const header = page.getByRole('banner')
  for (const [name, href] of entries) {
    await expect(header.getByRole('link', { name, exact: true })).toHaveAttribute('href', href)
  }
}

async function expectEntries(page: Page, entries: typeof ENTRIES | typeof ENTRIES_EN = ENTRIES) {
  await expect(page.locator('h1')).toHaveText(
    entries === ENTRIES_EN ? 'Hi, I’m Curry' : '你好，我是 Curry',
  )
  await expectHeader(page, entries)
}

test.describe('顶部导航', () => {
  test.use({ locale: 'zh-CN' })

  test('顶部导航 / 桌面导航：/ 与 /login 页眉相同', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    const texts: string[] = []
    for (const path of ['/', '/login']) {
      await page.goto(path)
      await expectHeader(page)
      texts.push(await page.getByRole('banner').innerText())
    }
    expect(texts[1]).toBe(texts[0])
  })

  test('顶部导航 / 手机菜单', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 720 })
    await page.goto('/')
    const header = page.getByRole('banner')
    const button = header.getByRole('button', { name: '菜单' })
    await expect(header.getByRole('link')).toHaveText(['curryxu'])

    await button.focus()
    await page.keyboard.press('Enter')
    await expect(header.getByRole('link')).toHaveText([
      'curryxu',
      '博客',
      '我的秘书',
      '账号',
      '我的秘书',
    ])
    await expect(header.getByRole('list', { name: '下载' }).getByRole('link')).toHaveText([
      '我的秘书',
    ])

    await page.keyboard.press('Tab')
    await page.keyboard.press('Escape')
    await expect(header.getByRole('link')).toHaveText(['curryxu'])
    await expect(button).toBeFocused()
  })

  test('顶部导航：768px 起不收进菜单', async ({ page }) => {
    await page.setViewportSize({ width: 767, height: 720 })
    await page.goto('/')
    const menu = page.getByRole('button', { name: '菜单' })
    await expect(menu).toBeVisible()
    await page.setViewportSize({ width: 768, height: 720 })
    await expect(menu).toHaveCount(0)

    // 展开的下载列表不能撑出横向滚动条
    await page.getByRole('button', { name: '下载' }).click()
    await expectAccessible(page, '下载展开')
  })
})

test.describe('下载入口', () => {
  test.use({ locale: 'zh-CN' })

  test('下载入口 / 收起', async ({ page }) => {
    await page.goto('/')
    const button = page.getByRole('button', { name: '下载' })
    const item = page.getByRole('banner').locator('a[href="/download"]')

    await button.hover()
    await expect(item).toBeHidden()
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(item).toBeVisible()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Escape')
    await expect(item).toBeHidden()
    await expect(button).toBeFocused()

    await button.click()
    await expect(item).toBeVisible()
    await page.locator('h1').click()
    await expect(item).toBeHidden()
  })
})

test.describe('语言选择', () => {
  test.use({ locale: 'en-US' })

  test('语言选择 / 切换并记住', async ({ page }) => {
    await page.goto('/')
    await expectHeader(page, ENTRIES_EN)
    await page.getByRole('button', { name: '中文' }).click()
    await expectHeader(page)

    await page.reload()
    await expectHeader(page)
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await page.goto('/login')
    await expect(page.locator('h1')).toHaveText('登录')
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  })
})

test.describe('主页内容与入口', () => {
  test.use({ locale: 'en-US' })

  test('主页内容与入口：英文浏览器看到英文主页', async ({ page }) => {
    await page.goto('/')
    await expectEntries(page, ENTRIES_EN)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })
})

test.describe('主页内容与个人介绍', () => {
  test.use({ locale: 'zh-CN' })

  const about = (page: Page) => page.getByRole('heading', { level: 2, name: '关于我' })

  test('主页内容与个人介绍 / 跳到关于我：点「更多介绍」', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 480 })
    await page.goto('/')
    await expect(about(page)).not.toBeInViewport()
    await page.getByRole('link', { name: '更多介绍' }).click()
    await expect(about(page)).toBeInViewport()
  })

  test('主页内容与个人介绍 / 跳到关于我：直接打开 /#about', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 480 })
    await page.goto('/#about')
    await expect(about(page)).toBeInViewport()
  })

  test('工作年限自动计算 / 按设备日期', async ({ page }) => {
    await page.clock.setFixedTime(new Date(2027, 5, 30, 12))
    await page.goto('/')
    await expect(page.getByRole('main')).toContainText('超过 15 年')
  })

  test('照片不带元数据：照片是单独的同源文件', async ({ page }) => {
    await page.goto('/')
    const photo = page.getByRole('img', { name: 'Curry' })
    await expect(photo).toHaveJSProperty('naturalWidth', 624)
    await expect(photo).toHaveJSProperty('naturalHeight', 624)
    expect(await photo.getAttribute('src')).toMatch(/^\/assets\/.+\.jpg$/)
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

  for (const [scheme, showcase, plain] of [
    ['light', 'rgb(255, 255, 255)', 'rgb(247, 248, 248)'],
    ['dark', 'rgb(15, 16, 17)', 'rgb(15, 16, 17)'],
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
        expect(painted, path).toBe(path === '/' ? showcase : plain)
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(
          violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
          path,
        ).toEqual([])
      }
    })
  }

  test('外观与小屏可访问：账号页面底色不变', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    for (const [path, background] of [
      ['/', 'rgb(255, 255, 255)'],
      ['/login', 'rgb(247, 248, 248)'],
    ]) {
      await page.goto(path)
      await expect(page.locator('h1')).toBeVisible()
      await expect(page.locator('html')).toHaveCSS('background-color', background)
    }
    await expect(page.getByRole('banner')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  })

  async function tabThrough(page: Page, count: number) {
    const reached: string[] = []
    for (let i = 0; i < count; i++) {
      await page.keyboard.press('Tab')
      const focused = page.locator(':focus')
      await expect(focused).toHaveCSS('outline-style', 'solid')
      await expect(focused).toHaveCSS('outline-width', '2px')
      reached.push(
        await focused.evaluate((el) => (el.getAttribute('aria-label') ?? el.textContent)!.trim()),
      )
    }
    return reached
  }

  test('外观与小屏可访问：键盘顺序与页脚', async ({ page }) => {
    await page.goto('/')
    await expectEntries(page)
    expect(await tabThrough(page, 12)).toEqual([
      '跳到正文',
      'curryxu',
      '博客',
      '我的秘书',
      '下载',
      '账号',
      'English',
      '更多介绍',
      '我的秘书',
      '用户协议',
      '隐私政策',
      '回到顶部',
    ])
    await expectAccessible(page, '/')
  })

  for (const rootSize of [16, 32]) {
    test(`外观与小屏可访问：小屏与键盘（根字号 ${rootSize}px）`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await page.goto('/')
      await page.evaluate((size) => {
        document.documentElement.style.fontSize = `${size}px`
      }, rootSize)
      await expect(page.locator('h1')).toBeVisible()
      await expectAccessible(page, '/')

      expect(await tabThrough(page, 4)).toEqual(['跳到正文', 'curryxu', 'English', '菜单'])
      await page.keyboard.press('Enter')
      await expectAccessible(page, '菜单展开')
      expect(await tabThrough(page, 4)).toEqual(['博客', '我的秘书', '账号', '我的秘书'])
    })
  }
})
