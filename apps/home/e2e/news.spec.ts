import type { Page } from '@playwright/test'
import { DAYS } from '../src/features/daily-news/fixtures.ts'
import { expect, test } from './support/fixtures.ts'
import { expectAccessible, overlaps, swipe } from './support/pages.ts'

const LATEST = '某开源数据库发布新版本'
const EARLIER = '某浏览器更新了标签页分组'
// 长到任何字体下都比 320px 宽得多
const UNBROKEN = 'x7Qz'.repeat(100)

const headline = (page: Page, name: string) => page.getByRole('heading', { level: 3, name })

/** 打开后页面是 2026-12-27 的早报；等正文出来再做检查 */
async function openLatest(page: Page, path = '/news') {
  await page.goto(path)
  await expect(headline(page, LATEST)).toBeVisible()
}

async function expectIssue(page: Page, date: string, name: string) {
  await expect(headline(page, name)).toBeVisible()
  await expect(page.locator(`time[datetime="${date}"]`)).toBeVisible()
  await expect(page.getByRole('combobox')).toHaveValue(date)
}

/** 把最新一期换成指定的正文 */
async function serveSections(page: Page, sections: Record<string, string>) {
  await page.route('**/daily/2026-12-27.json', (route) =>
    route.fulfill({ json: { ...(DAYS['2026-12-27'] as object), sections } }),
  )
}

const setRootFontSize = (page: Page, size: number) =>
  page.evaluate((px) => {
    document.documentElement.style.fontSize = `${px}px`
  }, size)

/** 只靠 Tab 走到 target */
async function tabTo(page: Page, target: ReturnType<Page['locator']>) {
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((el) => el === document.activeElement)) return
  }
  await expect(target).toBeFocused()
}

const scrollLeft = (target: ReturnType<Page['locator']>) => target.evaluate((el) => el.scrollLeft)

// 页面的宽度和横向位置都没变
async function expectPageStill(page: Page, width: number) {
  expect(
    await page.evaluate(() => [
      document.documentElement.scrollWidth,
      window.innerWidth,
      window.scrollX,
      window.visualViewport!.offsetLeft,
    ]),
  ).toEqual([width, width, 0, 0])
}

test.describe('每日 AI 新闻', () => {
  test.use({ locale: 'zh-CN' })

  test('地址可直接打开 / 直接打开某一期早报', async ({ page }) => {
    const opened = await page.goto('/news?date=2026-12-27')
    expect(opened!.status()).toBe(200)
    await expectIssue(page, '2026-12-27', LATEST)
    const reloaded = await page.reload()
    expect(reloaded!.status()).toBe(200)
    await expectIssue(page, '2026-12-27', LATEST)
  })

  test('早报公开阅读 / 访客阅读，早报按不可信内容显示 / 标签与脚本', async ({ page }) => {
    const unexpected: string[] = []
    const apiRequests: string[] = []
    const popups: string[] = []
    page.context().on('request', (request) => {
      const url = new URL(request.url())
      if (url.origin !== 'https://curryxu.com') unexpected.push(request.url())
      else if (url.pathname.startsWith('/api')) apiRequests.push(url.pathname)
    })
    page.on('dialog', (dialog) => {
      popups.push(dialog.message())
      void dialog.dismiss()
    })
    page.context().on('page', (popup) => popups.push(popup.url()))

    await page.goto('/news', { waitUntil: 'networkidle' })

    await expect(headline(page, LATEST)).toBeVisible()
    const article = page.getByRole('article')
    await expect(article).toContainText('<session id>')
    await expect(article).toContainText('<script>alert(1)</script>')
    await expect(article).toContainText('::: note')
    // 先确认文字确实显示出来了，下面的「没有链接 / 图片」才算数
    for (const text of ['脚本链接', '明文链接', '架构示意图']) {
      await expect(article.getByText(text)).toBeVisible()
    }
    await expect(article.locator('script, img')).toHaveCount(0)
    await expect(article.getByRole('link', { name: '脚本链接' })).toHaveCount(0)
    await expect(article.getByRole('link', { name: '明文链接' })).toHaveCount(0)
    expect(unexpected).toEqual([])
    // 页眉的账号入口查一次登录状态，早报本身不碰 /api
    expect(apiRequests).toEqual(['/api/auth/session'])
    expect(popups).toEqual([])
  })

  test('正文用长文阅读色，链接悬停时下划线加粗', async ({ page }) => {
    await openLatest(page)
    const article = page.getByRole('article')
    // 浅色下 --fg-reading 和 --fg 同值，深色下才分得开（#e3e6ea）
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect.soft(article.getByText('::: note')).toHaveCSS('color', 'rgb(227, 230, 234)')
    const link = article.locator('a[target="_blank"]').first()
    await expect(link).toHaveCSS('text-decoration-line', 'underline')
    await link.hover()
    await expect.soft(link).toHaveCSS('text-decoration-thickness', '2px')
  })

  test('早报公开阅读 / 认证服务不可用', async ({ page }) => {
    await page.route('**/api/**', (route) => route.fulfill({ status: 500 }))
    await page.goto('/news', { waitUntil: 'networkidle' })
    await expectIssue(page, '2026-12-27', LATEST)
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('翻看往期 / 上一期与浏览器后退', async ({ page }) => {
    await openLatest(page)
    await page.getByRole('link', { name: '上一期' }).click()
    await expectIssue(page, '2026-12-26', EARLIER)
    await expect(page).toHaveURL('/news?date=2026-12-26')
    await expect(headline(page, LATEST)).toHaveCount(0)

    await page.goBack()
    await expectIssue(page, '2026-12-27', LATEST)
    await expect(page).toHaveURL('/news')
    await page.goForward()
    await expectIssue(page, '2026-12-26', EARLIER)

    await page.getByRole('link', { name: '下一期' }).click()
    await expectIssue(page, '2026-12-27', LATEST)
    await expect(page).toHaveURL('/news?date=2026-12-27')
    await page.goBack()
    await expectIssue(page, '2026-12-26', EARLIER)
    await expect(page).toHaveURL('/news?date=2026-12-26')
    await page.goForward()
    await expectIssue(page, '2026-12-27', LATEST)
  })

  test('缺期与当天未发布 / 指定日期没有早报：链接与提示之间留白', async ({ page }) => {
    await page.goto('/news?date=2026-12-19')
    const link = page.getByRole('link', { name: '查看最新一期' })
    const message = page.getByText('这一天没有早报')
    await expect(message).toBeVisible()
    const above = (await message.boundingBox())!
    // 至少隔一个 --space-4，不能贴在一起
    expect((await link.boundingBox())!.y - above.y - above.height).toBeGreaterThanOrEqual(15)
    await link.click()
    await expectIssue(page, '2026-12-27', LATEST)
  })

  test('早报数据不可当网页打开 / 被写入了网页内容', async ({ page }) => {
    const popups: string[] = []
    page.on('dialog', (dialog) => {
      popups.push(dialog.message())
      void dialog.dismiss()
    })
    await openLatest(page)
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      // 变成下载的地址，goto 会以失败结束
      page.goto('/daily/2026-12-20.json').catch(() => null),
    ])
    expect(download.url()).toBe('https://curryxu.com/daily/2026-12-20.json')
    await download.delete()
    await expect(page).toHaveURL('/news')
    expect(popups).toEqual([])
  })

  test('早报按不可信内容显示 / 宽表格：320px 下键盘横向滚动', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await openLatest(page)
    const region = page.getByRole('region', { name: 'GitHub 趋势表格 1' })
    await tabTo(page, region)
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => scrollLeft(region)).toBeGreaterThan(0)
    await expectPageStill(page, 320)
  })

  // jsdom 不排版，这几样只有真浏览器量得出来。长度都取到上限（src/features/daily-news/Markdown.tsx）
  for (const [name, unit] of [
    ['全角括号', '（'],
    ['弯引号', '“'],
    ['超大表格', ''],
  ]) {
    test(`早报按不可信内容显示：长度取到上限的${name}在限时内显示完`, async ({ page }) => {
      const table = `${'|h'.repeat(4000)}|\n${'|-'.repeat(4000)}|\n${'x\n'.repeat(4000)}`
      const source = (unit ? unit.repeat(50_000) : table).slice(0, 50_000)
      await serveSections(page, { rss: source, github: source })
      const start = Date.now()
      await page.goto('/news')
      await expect(page.getByRole('article').locator('section')).toHaveCount(2)
      expect(Date.now() - start).toBeLessThan(3000)
    })
  }

  for (const column of [2, 3]) {
    test(`早报按不可信内容显示：窄表格第 ${column} 列有拆不开的长串`, async ({ page }) => {
      const row = ['甲', '乙', '丙']
      row[column - 1] = UNBROKEN
      await serveSections(page, {
        github: `| 项目 | 语言 | 说明 |\n| --- | --- | --- |\n| ${row.join(' | ')} |\n`,
      })
      await page.setViewportSize({ width: 320, height: 640 })
      await page.goto('/news')
      const scroller = page.getByRole('article').locator('table').locator('..')
      await expect(scroller).toContainText(UNBROKEN)

      for (const size of [16, 32]) {
        await setRootFontSize(page, size)
        await expect(scroller).toHaveAttribute('tabindex', '0')
        await expectAccessible(page, `${size}px`)
      }
      await tabTo(page, scroller)
      await page.keyboard.press('ArrowRight')
      await expect.poll(() => scrollLeft(scroller)).toBeGreaterThan(0)
      await expectPageStill(page, 320)
    })
  }
})

test.describe('每日 AI 新闻：手机触屏', () => {
  test.use({
    locale: 'zh-CN',
    viewport: { width: 375, height: 667 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  })

  test('翻看往期：点按上一期、选日期，横滑宽表格只滚表格', async ({ page }) => {
    await openLatest(page)
    await page.getByRole('link', { name: '上一期' }).tap()
    await expectIssue(page, '2026-12-26', EARLIER)
    await page.getByRole('combobox', { name: '往期' }).selectOption('2026-12-27')
    await expectIssue(page, '2026-12-27', LATEST)
    await expect(page).toHaveURL('/news?date=2026-12-27')

    const region = page.getByRole('region', { name: 'GitHub 趋势表格 1' })
    await region.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const box = (await region.boundingBox())!
    // Playwright 没有滑动手势：手指从区域中间向左划 200px
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    await swipe(page, from, { x: from.x - 200, y: from.y })
    await expect.poll(() => scrollLeft(region)).toBeGreaterThan(0)
    await expectPageStill(page, 375)
  })
})

for (const [locale, title] of [
  ['zh-CN', '每日 AI 新闻'],
  ['en-US', 'Daily AI News'],
] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`/news 可访问（${locale} ${colorScheme}）`, () => {
      test.use({ locale, colorScheme, viewport: { width: 320, height: 640 } })

      test('外观与小屏可访问：320px，根字号 16px 与 32px', async ({ page }) => {
        await openLatest(page)
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
        for (const size of [16, 32]) {
          await setRootFontSize(page, size)
          await expectAccessible(page, `早报 ${size}px`)
        }
        // 缺期的样子另有链接，一并检查
        await page.goto('/news?date=2026-12-19')
        await expect(
          page.getByRole('main').getByRole('link', { name: /最新|latest/ }),
        ).toBeVisible()
        await setRootFontSize(page, 32)
        await expectAccessible(page, '缺期 32px')
      })
    })
  }

  test.describe(`页眉 768px（${locale}）`, () => {
    test.use({ locale, viewport: { width: 768, height: 720 } })

    test('顶部导航：多一项后没有横向滚动条、没有重叠', async ({ page }) => {
      await openLatest(page)
      await expect(page.getByRole('banner').getByRole('link', { name: title })).toBeVisible()
      await expectAccessible(page, locale)
      expect(await overlaps(page)).toEqual([])
    })
  })
}
