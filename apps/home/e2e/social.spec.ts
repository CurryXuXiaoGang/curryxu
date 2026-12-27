import type { Locator, Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { expectAccessible } from './support/pages.ts'

// 动画中的方格永远不"稳定"：不对它们用 click / hover / scrollIntoViewIfNeeded

const region = (page: Page) => page.getByRole('region', { name: '在这些平台找到我' })
const row = (page: Page) => region(page).getByRole('list')
const firstTile = (page: Page) => region(page).getByRole('link', { name: '抖音' })
const pause = (page: Page) => region(page).getByRole('button', { name: '暂停' })
const x = async (tile: Locator) => (await tile.boundingBox())!.x

/** 等这一排的动画进入指定状态（下一帧已生效），不靠固定时长 */
async function expectPlayState(page: Page, state: 'running' | 'paused') {
  await expect
    .poll(() =>
      row(page).evaluate((el) => {
        const [animation] = el.getAnimations()
        return animation && !animation.pending ? animation.playState : null
      }),
    )
    .toBe(state)
}

async function expectMoving(page: Page) {
  await expectPlayState(page, 'running')
  const from = await x(firstTile(page))
  await expect.poll(() => x(firstTile(page))).toBeLessThan(from - 5)
}

async function expectStill(page: Page, tile = firstTile(page)) {
  const from = await x(tile)
  await page.waitForTimeout(2000)
  expect(await x(tile)).toBe(from)
}

/** 焦点所在的方格连同 4px 焦点环都在视口内 */
async function expectFocusedFullyVisible(page: Page, name: string) {
  const focused = page.locator(':focus')
  await expect(focused).toHaveAccessibleName(name)
  await expect
    .poll(() =>
      focused.evaluate((el) => {
        const box = el.getBoundingClientRect()
        return (
          box.left >= 4 &&
          box.right <= document.documentElement.clientWidth - 4 &&
          box.top >= 0 &&
          box.bottom <= window.innerHeight
        )
      }),
    )
    .toBe(true)
}

const NAMES = [
  '抖音',
  '小红书',
  'Facebook',
  'Instagram',
  'Telegram',
  'X',
  'Reddit',
  'YouTube @example',
  '微信公众号',
]

test.describe('自媒体滚动可停', () => {
  test.use({ locale: 'zh-CN' })

  test('自媒体滚动可停 / 暂停与继续', async ({ page }) => {
    await page.goto('/')
    await expectMoving(page)

    await pause(page).click()
    await expectPlayState(page, 'paused')
    await expectStill(page)

    await region(page).getByRole('button', { name: '继续' }).click()
    await expectMoving(page)
  })

  test('自媒体滚动可停 / 悬停与键盘：鼠标悬停时停止', async ({ page }) => {
    await page.goto('/')
    await row(page).evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await expectMoving(page)

    const viewport = page.viewportSize()!
    const box = (await firstTile(page).boundingBox())!
    await page.mouse.move(viewport.width / 2, box.y + box.height / 2)
    await expectPlayState(page, 'paused')
    await expectStill(page)

    await page.mouse.move(0, 0)
    await expectMoving(page)
  })

  for (const width of [1280, 375]) {
    test(`自媒体滚动可停 / 悬停与键盘：滚动一阵后 Tab 走过（${width}px）`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 })
      await page.goto('/')
      await expectMoving(page)
      // 直接拨到滚了 40 秒的位置，第一个方格早已移出视口
      await row(page).evaluate((el) => {
        el.getAnimations()[0].currentTime = 40_000
      })
      await expect.poll(() => x(firstTile(page))).toBeLessThan(-width)

      await pause(page).focus()
      for (const name of NAMES) {
        await page.keyboard.press('Tab')
        await expectFocusedFullyVisible(page, name)
      }
      await expectStill(page, region(page).getByRole('button', { name: '微信公众号' }))

      await page.keyboard.press('Tab')
      await expect(page.locator(':focus')).toHaveAccessibleName('用户协议')
      // 焦点离开后从头继续滚，没有残留的横向滚动位置
      await expectMoving(page)
      expect(await row(page).evaluate((el) => el.scrollLeft + el.parentElement!.scrollLeft)).toBe(0)

      // 反向进入：从最后一个方格开始
      await page.keyboard.press('Shift+Tab')
      for (const name of [...NAMES].reverse()) {
        await expectFocusedFullyVisible(page, name)
        await page.keyboard.press('Shift+Tab')
      }
    })
  }

  test('自媒体滚动可停 / 暂停与继续：悬停再移开不会解除暂停', async ({ page }) => {
    await page.goto('/')
    await row(page).evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await pause(page).click()
    await expectPlayState(page, 'paused')

    const box = (await firstTile(page).boundingBox())!
    await page.mouse.move(page.viewportSize()!.width / 2, box.y + box.height / 2)
    await page.mouse.move(0, 0)
    await expectPlayState(page, 'paused')
    await expectStill(page)
  })

  test('自媒体滚动可停：鼠标点重复的方格能打开，但不让它得到焦点', async ({ page }) => {
    await page.goto('/')
    await row(page).evaluate((el) => {
      el.scrollIntoView({ block: 'center' })
      el.getAnimations()[0].currentTime = 40_000
      el.addEventListener('click', (event) => {
        event.preventDefault()
        el.dataset.clicked = (event.target as Element).closest('li')!.ariaHidden ?? 'first'
      })
    })
    const box = (await row(page).locator('li').first().boundingBox())!
    // 鼠标移上去这一排就停了，再取正中间那个方格
    const point = { x: page.viewportSize()!.width / 2, y: box.y + box.height / 2 }
    await page.mouse.move(point.x, point.y)
    await expectPlayState(page, 'paused')
    const tile = await page.evaluate(({ x, y }) => {
      const link = document.elementFromPoint(x, y)!.closest('li')!
      const rect = link.getBoundingClientRect()
      return { x: rect.left + rect.width / 2, hidden: link.ariaHidden }
    }, point)
    expect(tile.hidden).toBe('true')

    await page.mouse.click(tile.x, point.y)
    await expect(row(page)).toHaveAttribute('data-clicked', 'true')
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
  })

  test('自媒体滚动可停：时长按份数算，内容安全策略不拦', async ({ page }) => {
    await page.addInitScript(() => {
      const violations: string[] = []
      Object.assign(window, { violations })
      document.addEventListener('securitypolicyviolation', (event) =>
        violations.push(event.violatedDirective),
      )
    })
    const response = await page.goto('/')
    expect(response!.headers()['content-security-policy']).toContain("style-src 'self'")
    // 9 个平台 × 每半段 2 份 × 5 秒
    await expect(row(page)).toHaveCSS('animation-duration', '90s')
    await expectMoving(page)
    await pause(page).click()
    await expectPlayState(page, 'paused')
    expect(
      await page.evaluate(() => (window as unknown as { violations: string[] }).violations),
    ).toEqual([])
  })
})

test.describe('公众号二维码', () => {
  test.use({ locale: 'zh-CN' })

  test.beforeEach(async ({ page }) => {
    await page.route('**/fixture-qr.png', (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M0 0h4v4H0z"/></svg>',
      }),
    )
  })

  const dialog = (page: Page) => page.getByRole('dialog', { name: '微信公众号' })
  const wechat = (page: Page) => region(page).getByRole('button', { name: '微信公众号' })
  const close = (page: Page) => dialog(page).getByRole('button', { name: '关闭' })

  test('公众号二维码 / 打开与关闭', async ({ page }) => {
    await page.goto('/')
    await expectMoving(page)
    await pause(page).focus()
    for (let i = 0; i < NAMES.length; i++) await page.keyboard.press('Tab')
    await expect(wechat(page)).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeVisible()
    await expect(dialog(page)).toHaveAccessibleDescription('用微信扫一扫')
    const qr = dialog(page).getByRole('img', { name: '公众号二维码' })
    await expect(qr).toBeVisible()
    await expect
      .poll(() => qr.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0)
    await expectAccessible(page, '二维码弹窗')

    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    await expectFocusedFullyVisible(page, '微信公众号')
    await expect(wechat(page)).toBeFocused()

    // close 事件比弹窗消失晚一帧；组件收到后撤掉图片，这时再按回车
    await expect(page.locator('dialog img')).toHaveCount(0)

    // 关闭按钮同样把焦点送回来
    await page.keyboard.press('Enter')
    await close(page).focus()
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeHidden()
    await expectFocusedFullyVisible(page, '微信公众号')
  })

  test('公众号二维码 / 打开与关闭：320px、根字号 200% 时放得下，关闭按钮够得着', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('/')
    // 经 CSSOM 设置，不受 style-src 'self' 限制
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'))
    await wechat(page).focus()
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeVisible()
    await expect(dialog(page).getByRole('heading')).toHaveCSS('font-weight', '600')
    expect(
      await dialog(page).evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0)
    // 内容超高时弹窗自己纵向滚动，滚过去整个按钮都在视口里
    await close(page).scrollIntoViewIfNeeded()
    await expect(close(page)).toBeInViewport({ ratio: 1 })
    await close(page).click()
    await expect(dialog(page)).toBeHidden()
  })

  for (const width of [320, 1280]) {
    test(`公众号二维码 / 打开与关闭：鼠标点重复的方格，关闭后这一排照常滚动（${width}px）`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 640 })
      await page.goto('/')
      await row(page).evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await pause(page).click()
      await expectPlayState(page, 'paused')
      // 把第二份的公众号方格拨到视口中间
      const hidden = row(page).locator('li').nth(17)
      await row(page).evaluate((el: HTMLElement) => {
        const item = el.children[17] as HTMLElement
        const animation = el.getAnimations()[0]
        const { duration } = animation.effect!.getTiming()
        const centre = item.offsetLeft - el.offsetLeft + item.offsetWidth / 2
        const shift = centre - document.documentElement.clientWidth / 2
        animation.currentTime = (shift / (el.scrollWidth / 2)) * Number(duration)
      })
      await region(page).getByRole('button', { name: '继续' }).click()
      await page.mouse.move(0, 0)

      const box = (await hidden.boundingBox())!
      await page.mouse.move(width / 2, box.y + box.height / 2)
      await expectPlayState(page, 'paused')
      await page.mouse.down()
      await page.mouse.up()
      await expect(dialog(page)).toBeVisible()

      const button = (await close(page).boundingBox())!
      expect(button.height).toBeGreaterThanOrEqual(44)
      expect(button.width).toBeGreaterThanOrEqual(44)
      await expectAccessible(page, '二维码弹窗')

      await close(page).click()
      await expect(dialog(page)).toBeHidden()
      await expect(wechat(page)).toBeFocused()
      // 只用鼠标：不显示焦点样式，这一排不切到静止布局
      expect(await wechat(page).evaluate((el) => el.matches(':focus-visible'))).toBe(false)
      await page.mouse.move(0, 0)
      await expectMoving(page)
    })
  }
})

test.describe('自媒体滚动可停（触屏）', () => {
  test.use({
    locale: 'zh-CN',
    viewport: { width: 375, height: 720 },
    hasTouch: true,
    isMobile: true,
  })

  test('自媒体滚动可停 / 暂停与继续：触屏点一下之后照常移动', async ({ page }) => {
    await page.goto('/')
    await row(page).evaluate((el) => {
      el.scrollIntoView({ block: 'center' })
      // 只看停不停，不真的打开新标签页
      el.addEventListener('click', (event) => {
        event.preventDefault()
        el.dataset.clicked = 'true'
      })
    })
    await expectMoving(page)
    const box = (await row(page).boundingBox())!
    await page.touchscreen.tap(100, box.y + box.height / 2)
    await expect(row(page)).toHaveAttribute('data-clicked', 'true')
    await expectMoving(page)
    await expect(pause(page)).toBeVisible()
  })
})

test.describe('减少动态效果时不滚动', () => {
  test.use({ locale: 'zh-CN' })

  test('减少动态效果时不滚动 / 打开前已设置', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 375, height: 720 })
    await page.goto('/')
    await expect(row(page).locator('li')).toHaveCount(9)
    await expect(pause(page)).toHaveCount(0)
    await row(page).evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await expectStill(page)

    const wechat = region(page).getByRole('button', { name: '微信公众号' })
    await expect(wechat).not.toBeInViewport()
    const box = (await firstTile(page).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(5000, 0)
    await expect(wechat).toBeInViewport({ ratio: 0.99 })
    await expectAccessible(page, '/')
  })

  test('减少动态效果时不滚动 / 打开后才设置', async ({ page }) => {
    await page.goto('/')
    await expectMoving(page)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(pause(page)).toHaveCount(0)
    await expect(row(page).locator('li')).toHaveCount(9)
    expect(await row(page).evaluate((el) => el.getAnimations().length)).toBe(0)
    await expectStill(page)
  })
})
