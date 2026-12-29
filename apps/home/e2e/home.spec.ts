import AxeBuilder from '@axe-core/playwright'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { ALICE, expectAccessible, overlaps, signIn } from './support/pages.ts'

const ENTRIES = [
  ['博客', 'https://blog.curryxu.com'],
  ['我的秘书', 'https://mysecretary.curryxu.com'],
  ['每日 AI 新闻', '/news'],
  ['登录', '/login'],
] as const

const ENTRIES_EN = [
  ['Blog', 'https://blog.curryxu.com'],
  ['mysecretary', 'https://mysecretary.curryxu.com'],
  ['Daily AI News', '/news'],
  ['Sign in', '/login'],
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
      '每日 AI 新闻',
      '登录',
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

  test('顶部导航：放大字号后语言按钮换到下一行时靠右', async ({ page }) => {
    // 英文导航在 768px、32px 根字号下比内容区还宽，语言按钮必然另起一行，不取决于字体宽度
    await page.addInitScript(() => sessionStorage.setItem('visitLang', 'en'))
    await page.setViewportSize({ width: 768, height: 720 })
    await page.goto('/')
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '32px'
    })
    const header = page.getByRole('banner')
    const account = (await header.getByRole('link', { name: 'Sign in' }).boundingBox())!
    const language = (await header.getByRole('button', { name: '中文' }).boundingBox())!
    expect(language.y).toBeGreaterThanOrEqual(account.y + account.height)
    // 与内容区右缘对齐（768px 起两侧留白相同）
    const site = (await header.getByRole('link', { name: 'curryxu' }).boundingBox())!
    expect(language.x + language.width).toBeCloseTo(768 - site.x, 0)
    expect(await overlaps(page)).toEqual([])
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

  test('语言选择 / 下次打开回到系统语言', async ({ page, context }) => {
    await page.goto('/')
    await page.getByRole('button', { name: '中文' }).click()
    await expectHeader(page)
    await page.close()

    const reopened = await context.newPage()
    await reopened.goto('/')
    await expectEntries(reopened, ENTRIES_EN)
  })
})

test.describe('语言选择（中文浏览器）', () => {
  test.use({ locale: 'zh-CN' })

  test('语言选择 / 以前记住的选择作废', async ({ page }) => {
    await page.goto('/')
    await page.evaluate(() => localStorage.setItem('lang', 'en'))
    await page.reload()
    await expectEntries(page)
    expect(await page.evaluate(() => localStorage.getItem('lang'))).toBeNull()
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

  test('主页内容与个人介绍：照片在手机上 148px，768px 起 208px', async ({ page }) => {
    const photo = page.getByRole('img', { name: 'Curry' })
    await page.setViewportSize({ width: 767, height: 720 })
    await page.goto('/')
    await expect(photo).toHaveCSS('width', '148px')
    await expect(photo).toHaveCSS('height', '148px')
    await page.setViewportSize({ width: 768, height: 720 })
    await expect(photo).toHaveCSS('width', '208px')
    await expect(photo).toHaveCSS('height', '208px')
  })

  test('照片不带元数据：照片是单独的同源文件', async ({ page }) => {
    await page.goto('/')
    const photo = page.getByRole('img', { name: 'Curry' })
    await expect(photo).toHaveJSProperty('naturalWidth', 624)
    await expect(photo).toHaveJSProperty('naturalHeight', 624)
    expect(await photo.getAttribute('src')).toMatch(/^\/assets\/.+\.jpg$/)
  })
})

test.describe('自媒体入口', () => {
  test.use({ locale: 'zh-CN' })

  for (const [scheme, tile, suffix] of [
    ['light', 'rgb(243, 244, 245)', ''],
    ['dark', 'rgb(35, 36, 39)', '-dark'],
  ] as const) {
    test(`自媒体入口：方格与图标（${scheme}）`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto('/')
      const region = page.getByRole('region', { name: '在这些平台找到我' })
      await expect(region.getByRole('listitem')).toHaveCount(9)

      const link = region.getByRole('link', { name: 'Instagram' })
      await expect(link).toHaveCSS('background-color', tile)
      await expect(link).toHaveCSS('border-radius', '20px')

      // 图标滑到附近才加载
      await region.evaluate((el) => el.scrollIntoView())
      // 图标都能画出来，是单独的同源文件（CSP 不放行 data:），深色下换成深色版。
      // 这一排在移动，不能对里面的元素用 scrollIntoViewIfNeeded
      for (const image of await region.locator('img').all()) {
        await expect(image).not.toHaveJSProperty('naturalWidth', 0)
        expect(await image.evaluate((el: HTMLImageElement) => el.currentSrc)).toMatch(
          /^https:\/\/curryxu\.com\/assets\/.+\.svg$/,
        )
      }
      for (const name of ['抖音', 'Instagram', 'X']) {
        const image = region.getByRole('link', { name, exact: true }).locator('img')
        const id = name === '抖音' ? 'douyin' : name.toLowerCase()
        expect(await image.evaluate((el: HTMLImageElement) => el.currentSrc)).toMatch(
          new RegExp(`/${id}${suffix}-[\\w-]{8}\\.svg$`),
        )
      }
    })
  }

  test('自媒体入口：方格在手机上 144px，768px 起 168px', async ({ page }) => {
    const tile = page.getByRole('link', { name: 'Facebook' })
    await page.setViewportSize({ width: 767, height: 720 })
    await page.goto('/')
    await expect(tile).toHaveCSS('width', '144px')
    await expect(tile).toHaveCSS('height', '144px')
    await page.setViewportSize({ width: 768, height: 720 })
    await expect(tile).toHaveCSS('width', '168px')
    await expect(tile).toHaveCSS('height', '168px')
  })
})

test.describe('最近的文章占位', () => {
  test.use({ locale: 'zh-CN' })

  test('最近的文章占位 / 博客不可用', async ({ page }) => {
    const blogRequests: string[] = []
    await page.route('https://blog.curryxu.com/**', (route) => route.abort())
    page.on('request', (request) => {
      if (new URL(request.url()).hostname === 'blog.curryxu.com') blogRequests.push(request.url())
    })

    await page.goto('/', { waitUntil: 'networkidle' })

    const posts = page.getByRole('region', { name: '最近的文章' })
    await expect(posts).toContainText('文章即将上线')
    await expect(posts).toContainText('第一篇写好后，会出现在这里')
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(blogRequests).toEqual([])
  })
})

test.describe('首页区块标题字号', () => {
  test.use({ locale: 'zh-CN' })

  for (const [device, width, size, lineHeight] of [
    ['桌面', 1280, '32px', '38.4px'],
    ['手机', 375, '26px', '31.2px'],
  ] as const) {
    test(`首页区块标题字号 / ${device}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 })
      await page.goto('/')
      for (const name of ['在这些平台找到我', '最近的文章', '关于我']) {
        const title = page.getByRole('heading', { level: 2, name })
        await expect(title).toHaveCSS('font-size', size)
        await expect(title).toHaveCSS('font-weight', '600')
        await expect(title).toHaveCSS('line-height', lineHeight)
      }
    })
  }
})

test.describe('主页不需要登录', () => {
  test.use({ locale: 'zh-CN' })

  test('主页不需要登录：认证服务不可用时主页照常', async ({ page }) => {
    const apiRequests: string[] = []
    await page.route('**/api/**', (route) => route.fulfill({ status: 500 }))
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api')) {
        apiRequests.push(`${request.method()} ${request.url()}`)
      }
    })

    await page.goto('/', { waitUntil: 'networkidle' })

    await expect(page.getByRole('banner').getByRole('link', { name: '登录' })).toBeVisible()
    await expectEntries(page)
    for (const name of ['在这些平台找到我', '最近的文章', '关于我']) {
      await expect(page.getByRole('region', { name })).toBeVisible()
    }
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(apiRequests).toEqual(['GET https://curryxu.com/api/auth/session'])
  })

  test('主页不需要登录：已登录时内容相同', async ({ page, auth }) => {
    auth.seedUser(ALICE)
    const content = async () => [
      await page.locator('main').innerText(),
      await page.getByRole('contentinfo').innerText(),
    ]
    const header = page.getByRole('banner')
    await page.goto('/')
    await expectEntries(page)
    const anonymous = await content()
    const anonymousHeader = await header.innerText()

    await signIn(page)

    await expect(page.locator('h1')).toHaveText('你好，我是 Curry')
    await expect(header.getByRole('link', { name: '账号', exact: true })).toBeVisible()
    expect(await content()).toEqual(anonymous)
    expect(await header.innerText()).toBe(anonymousHeader.replace('登录', '账号'))
    await expect(page.locator('body')).not.toContainText(ALICE.email)
    await expect(page.locator('body')).not.toContainText(ALICE.nickname)
  })
})

/** 页眉和它里面账号入口以外各项的框 */
async function otherBoxes(page: Page) {
  const header = page.getByRole('banner')
  const others = header.locator(
    'a:visible:not([href="/login"], [href="/account"]), button:visible, p:visible',
  )
  const found = [await header.boundingBox()]
  for (const item of await others.all()) found.push(await item.boundingBox())
  return found
}

/** signIn 只认中文界面；这里中英文都能登录 */
async function signInAnyLang(page: Page) {
  await page.goto('/login')
  await page.getByLabel(/^(邮箱|Email)$/).fill(ALICE.email)
  await page.getByLabel(/^(密码|Password)$/).fill(ALICE.password)
  await page.getByRole('button', { name: /^(登录|Sign in)$/ }).click()
  await page.waitForURL('https://curryxu.com/')
  // 主页页眉的查询发完再往下走
  await page.waitForLoadState('networkidle')
}

test.describe('页眉的账号入口', () => {
  test.use({ locale: 'zh-CN' })

  test.beforeEach(({ auth }) => {
    auth.seedUser(ALICE)
  })

  test('页眉的账号入口 / 未登录时点登录', async ({ page }) => {
    await page.goto('/')
    const header = page.getByRole('banner')
    await header.getByRole('link', { name: '登录', exact: true }).click()
    await expect(page).toHaveURL('https://curryxu.com/login')
    await expect(page.getByLabel('邮箱')).toBeVisible()
    await expect(page.getByText('需要登录后才能访问该页面')).toHaveCount(0)

    await page.getByLabel('邮箱').fill(ALICE.email)
    await page.getByLabel('密码', { exact: true }).fill(ALICE.password)
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL('https://curryxu.com/')
    await expect(header.getByRole('link', { name: '账号', exact: true })).toBeVisible()
  })

  test('页眉的账号入口 / 已登录时显示账号', async ({ page }) => {
    await signIn(page)
    const header = page.getByRole('banner')
    for (const path of ['/', '/download', '/legal/terms']) {
      await page.goto(path)
      await expect(header.getByRole('link', { name: '账号', exact: true })).toHaveAttribute(
        'href',
        '/account',
      )
      await expect(header).not.toContainText(ALICE.email)
      await expect(header).not.toContainText(ALICE.nickname)
    }
  })
})

test.describe('页眉的账号入口（英文手机菜单）', () => {
  test.use({ locale: 'en-US', viewport: { width: 375, height: 720 } })

  test('页眉的账号入口 / 英文界面与手机菜单', async ({ page, auth }) => {
    auth.seedUser(ALICE)
    const header = page.getByRole('banner')
    const menu = header.getByRole('button', { name: 'Menu' })

    await page.goto('/')
    await menu.click()
    await expect(header.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute(
      'href',
      '/login',
    )

    await signInAnyLang(page)
    await menu.click()
    await expect(header.getByRole('link', { name: 'Account', exact: true })).toHaveAttribute(
      'href',
      '/account',
    )
  })
})

for (const copy of [
  {
    locale: 'zh-CN',
    signIn: '登录',
    account: '账号',
    menu: '菜单',
    desktopOrder: ['跳到正文', 'curryxu', '博客', '我的秘书', '每日 AI 新闻', '下载', 'English'],
    menuOrder: ['博客', '我的秘书', '每日 AI 新闻', '我的秘书'],
  },
  {
    locale: 'en-US',
    signIn: 'Sign in',
    account: 'Account',
    menu: 'Menu',
    desktopOrder: [
      'Skip to content',
      'curryxu',
      'Blog',
      'mysecretary',
      'Daily AI News',
      'Download',
      '中文',
    ],
    menuOrder: ['Blog', 'mysecretary', 'Daily AI News', 'mysecretary'],
  },
]) {
  test.describe(`查询登录状态期间的账号入口（${copy.locale}）`, () => {
    test.use({ locale: copy.locale })

    for (const width of [1280, 375]) {
      test(`查询登录状态期间的账号入口 / 答复前空着且不跳动（${width}px）`, async ({
        page,
        auth,
      }) => {
        auth.seedUser(ALICE)
        await page.setViewportSize({ width, height: 720 })
        await signInAnyLang(page)

        // 冻住页面里的定时器：超过 1 秒先显示「登录」的兜底不会触发
        await page.clock.install({ time: new Date('2027-01-01T00:00:00Z') })
        await page.clock.pauseAt(new Date('2027-01-01T01:00:00Z'))
        const gate = Promise.withResolvers<void>()
        let held = 0
        await page.route('**/api/auth/session', async (route) => {
          held++
          await gate.promise
          await route.continue()
        })
        await page.goto('/')
        await expect.poll(() => held).toBe(1)

        const header = page.getByRole('banner')
        const tabbed = async (count: number) => {
          const reached: string[] = []
          for (let i = 0; i < count; i++) {
            await page.keyboard.press('Tab')
            reached.push(
              await page
                .locator(':focus')
                .evaluate((el) => (el.getAttribute('aria-label') ?? el.textContent)!.trim()),
            )
          }
          return reached
        }
        // Tab 顺序里没有账号入口：它前面一项之后直接是后面一项
        if (width === 375) {
          const menu = header.getByRole('button', { name: copy.menu })
          await menu.focus()
          await page.keyboard.press('Enter')
          await expect(menu).toHaveAttribute('aria-expanded', 'true')
          expect(await tabbed(copy.menuOrder.length)).toEqual(copy.menuOrder)
        } else {
          expect(await tabbed(copy.desktopOrder.length)).toEqual(copy.desktopOrder)
        }
        await page.locator(':focus').blur()

        const pending = header.locator('a[href="/login"]')
        await expect(pending).toBeHidden()
        for (const name of [copy.signIn, copy.account]) {
          await expect(header.getByRole('link', { name, exact: true })).toHaveCount(0)
        }
        const before = await otherBoxes(page)
        // 页眉本身加账号入口以外的各项，少量到一项都说明选择器没选全
        expect(before).toHaveLength(width === 375 ? 9 : 7)
        const pendingBox = await pending.boundingBox()
        expect(pendingBox).not.toBeNull()

        gate.resolve()

        const account = header.getByRole('link', { name: copy.account, exact: true })
        await expect(account).toBeVisible()
        expect(await otherBoxes(page)).toEqual(before)
        expect(await account.boundingBox()).toEqual(pendingBox)
      })
    }

    test('查询登录状态期间的账号入口 / 超过一秒先显示登录且不跳动', async ({ page, auth }) => {
      auth.seedUser(ALICE)
      await signInAnyLang(page)

      await page.clock.install({ time: new Date('2027-01-01T00:00:00Z') })
      await page.clock.pauseAt(new Date('2027-01-01T01:00:00Z'))
      const gate = Promise.withResolvers<void>()
      let held = 0
      await page.route('**/api/auth/session', async (route) => {
        held++
        await gate.promise
        await route.continue()
      })
      await page.goto('/')
      await expect.poll(() => held).toBe(1)

      const header = page.getByRole('banner')
      await page.clock.runFor(1000)
      const fallback = header.getByRole('link', { name: copy.signIn, exact: true })
      await expect(fallback).toBeVisible()
      const before = await otherBoxes(page)
      expect(before).toHaveLength(7)
      const fallbackBox = await fallback.boundingBox()

      gate.resolve()

      const account = header.getByRole('link', { name: copy.account, exact: true })
      await expect(account).toBeVisible()
      expect(await otherBoxes(page)).toEqual(before)
      expect(await account.boundingBox()).toEqual(fallbackBox)
    })
  })
}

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
    await expect(page.getByRole('banner').getByRole('link', { name: '登录' })).toBeVisible()
    expect(await tabThrough(page, 23)).toEqual([
      '跳到正文',
      'curryxu',
      '博客',
      '我的秘书',
      '每日 AI 新闻',
      '下载',
      '登录',
      'English',
      '更多介绍',
      '我的秘书',
      '暂停',
      '抖音',
      '小红书',
      'Facebook',
      'Instagram',
      'Telegram',
      'X',
      'YouTube@example',
      '微信视频号小刚AI搭子',
      '微信公众号小刚AI搭子',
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
      await expect(page.getByRole('banner').getByRole('link', { name: '登录' })).toBeVisible()
      expect(await tabThrough(page, 5)).toEqual([
        '博客',
        '我的秘书',
        '每日 AI 新闻',
        '登录',
        '我的秘书',
      ])
    })
  }
})

test.describe('外观与小屏可访问（整站验收）', () => {
  test.use({ locale: 'zh-CN' })

  for (const [scheme, background] of [
    ['light', 'rgb(255, 255, 255)'],
    ['dark', 'rgb(15, 16, 17)'],
  ] as const) {
    test(`外观与小屏可访问：两种外观的检查，页眉页脚同底色（${scheme}）`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      for (const path of ['/', '/download']) {
        await page.goto(path)
        await expect(page.locator('h1')).toBeVisible()
        // 页眉、页脚自己不上色或与页面同色
        for (const landmark of [page.getByRole('banner'), page.getByRole('contentinfo')]) {
          const painted = await landmark.evaluate((el) => getComputedStyle(el).backgroundColor)
          expect(['rgba(0, 0, 0, 0)', background], path).toContain(painted)
        }
        await expect(page.locator('html')).toHaveCSS('background-color', background)
      }
    })
  }

  for (const path of ['/', '/download']) {
    for (const rootSize of [16, 32]) {
      test(`外观与小屏可访问：小屏与键盘，${path} 全部控件与不重叠（根字号 ${rootSize}px）`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: 320, height: 640 })
        await page.goto(path)
        // 经 CSSOM 设置，不受 style-src 'self' 限制
        await page.evaluate((size) => {
          document.documentElement.style.fontSize = `${size}px`
        }, rootSize)
        await expect(page.locator('h1')).toBeVisible()
        expect(await overlaps(page)).toEqual([])

        const controls = await page
          .locator('a[href]:visible:not([tabindex="-1"]), button:visible:not([tabindex="-1"])')
          .count()
        const reached = new Set<number>()
        for (let i = 0; i < controls; i++) {
          await page.keyboard.press('Tab')
          const focused = page.locator(':focus')
          await expect(focused).toHaveCSS('outline-style', 'solid')
          await expect(focused).toHaveCSS('outline-width', '2px')
          await expect(focused).toBeInViewport()
          reached.add(
            await focused.evaluate((el) => [...document.querySelectorAll('*')].indexOf(el)),
          )
        }
        expect(reached.size).toBe(controls)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        expect(overflow).toBeLessThanOrEqual(0)
      })
    }
  }

  test('外观与小屏可访问：主页与下载页没有内容安全策略违规', async ({ page }) => {
    const messages: string[] = []
    page.on('console', (message) => messages.push(message.text()))
    page.on('pageerror', (error) => messages.push(error.message))
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        console.log(`securitypolicyviolation ${event.violatedDirective} ${event.blockedURI}`)
      })
    })
    // 二维码同源应答，弹窗打开时的图片请求也过一遍
    await page.route('**/fixture-qr.png', (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"/>',
      }),
    )
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      for (const width of [1280, 375]) {
        await page.setViewportSize({ width, height: 720 })
        await page.goto('/', { waitUntil: 'networkidle' })
        await page.getByRole('button', { name: '微信公众号' }).click()
        await expect(page.getByRole('dialog')).toBeVisible()
        await page.goto('/download', { waitUntil: 'networkidle' })
        await expect(page.locator('h1')).toHaveText('我的秘书')
      }
    }
    expect(messages.filter((m) => /content security policy|securitypolicy/i.test(m))).toEqual([])
  })
})

test.describe('语言选择（整站验收）', () => {
  test.use({ locale: 'en-US' })

  test('语言选择 / 浏览器禁止本地存储', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => {
      const blocked = () => {
        throw new DOMException('blocked', 'SecurityError')
      }
      Storage.prototype.getItem = blocked
      Storage.prototype.setItem = blocked
    })
    await page.goto('/')
    await expect(page.locator('h1')).toHaveText('Hi, I’m Curry')

    await page.getByRole('button', { name: '中文' }).click()
    await expect(page.locator('h1')).toHaveText('你好，我是 Curry')
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('页面语言跟随访客选择 / 选择优先于浏览器：/login 输错密码', async ({ page, auth }) => {
    auth.seedUser(ALICE)
    await page.addInitScript(() => sessionStorage.setItem('visitLang', 'zh'))
    await page.goto('/login')
    await page.getByLabel('邮箱').fill(ALICE.email)
    await page.getByLabel('密码', { exact: true }).fill('wrong-one')
    await page.getByRole('button', { name: '登录' }).click()
    await expect(page.getByRole('alert')).toHaveText(/邮箱或密码/)
  })

  test('关于我 / 英文内容与中文对应：整页除「中文」按钮外没有汉字', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('h1')).toHaveText('Hi, I’m Curry')
    await expect(page.getByRole('button', { name: '中文' })).toHaveCount(1)
    const text = await page.locator('body').innerText()
    // 公众号名字是账号本身的名称，任何语言下都照原样显示
    expect(text.replace('中文', '').replaceAll('小刚AI搭子', '')).not.toMatch(/\p{Script=Han}/u)
  })
})

// 图标对比度按 SVG 里写的颜色算（social.test.tsx）；没写 fill 的路径缺省是黑色，会漏算
test('外观与小屏可访问：深色下每个平台图标与方格底色的对比度，图形都写明颜色', () => {
  const dir = join(import.meta.dirname, '../src/features/home/social/icons')
  for (const name of readdirSync(dir).filter((file) => file.endsWith('.svg'))) {
    const svg = readFileSync(join(dir, name), 'utf8')
    for (const [shape] of svg.matchAll(/<(path|circle|rect|polygon|ellipse)\b[^>]*>/g)) {
      expect(shape, name).toMatch(
        / fill="(#[0-9A-Fa-f]{6}|url\(#ig\))"| fill="none" stroke="#[0-9A-Fa-f]{6}"/,
      )
    }
  }
})

test.describe('照片不带元数据（构建产物）', () => {
  const APP = join(import.meta.dirname, '..')

  /** PNG 读 IHDR，JPEG 找 SOF 段 */
  function size(file: Buffer) {
    if (file.toString('latin1', 1, 4) === 'PNG') {
      return [file.readUInt32BE(16), file.readUInt32BE(20)]
    }
    for (let at = 2; at + 9 <= file.length; at += 2 + file.readUInt16BE(at + 2)) {
      if ([0xc0, 0xc1, 0xc2].includes(file[at + 1])) {
        return [file.readUInt16BE(at + 7), file.readUInt16BE(at + 5)]
      }
    }
  }

  test('照片不带元数据 / 检查发布的照片', async ({ page }) => {
    const response = page.waitForResponse(/\/assets\/portrait-.+\.jpg$/)
    await page.goto('/')
    // 与源文件逐字节相同，源文件的尺寸、体积和段检查（assets.test.ts）对产物同样成立
    const served = await (await response).body()
    expect(served.equals(readFileSync(join(APP, 'src/features/home/portrait.jpg')))).toBe(true)
  })

  test('照片不带元数据 / 原图不公开：构建产物与受版本控制的文件', () => {
    const root = join(APP, '../..')
    const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
      .split('\0')
      .map((name) => join(root, name))
    const built = readdirSync(join(APP, 'dist'), { recursive: true, encoding: 'utf8' }).map(
      (name) => join(APP, 'dist', name),
    )
    const images = [...tracked, ...built].filter((name) =>
      /\.(jpe?g|png|webp|avif|heic|gif|tiff?|bmp)$/i.test(name),
    )
    expect(images.length).toBeGreaterThan(0)
    for (const image of images) {
      // 出现新的位图格式时这里读不出尺寸，测试失败，需要补上读法
      const dimensions = size(readFileSync(image))
      expect(dimensions, image).toBeDefined()
      expect(dimensions, image).not.toEqual([1079, 1489])
    }
  })
})
