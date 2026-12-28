import { request } from 'node:https'
import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { SITE_PORT } from './support/port.ts'

// Chromium 与 WebKit 对 :focus-visible 的判断不一样，这个文件两个浏览器都跑

// WebKit 不认 host-resolver-rules：拦下请求转给本机假站点，其他域名一律掐掉
test.beforeEach(async ({ context, browserName }) => {
  if (browserName !== 'webkit') return
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname !== 'curryxu.com') return route.abort()
    const response = await new Promise<{ status: number; type: string; body: Buffer }>(
      (resolve, reject) => {
        request(
          {
            host: '127.0.0.1',
            port: SITE_PORT,
            path: url.pathname + url.search,
            headers: { host: url.hostname },
            rejectUnauthorized: false,
          },
          (res) => {
            const chunks: Buffer[] = []
            res.on('data', (chunk) => chunks.push(chunk))
            res.on('end', () =>
              resolve({
                status: res.statusCode!,
                type: res.headers['content-type'] ?? '',
                body: Buffer.concat(chunks),
              }),
            )
          },
        )
          .on('error', reject)
          .end()
      },
    )
    await route.fulfill({
      status: response.status,
      contentType: response.type,
      body: response.body,
    })
  })
})

const region = (page: Page) => page.getByRole('region', { name: '在这些平台找到我' })
const row = (page: Page) => region(page).getByRole('list')
// 九个平台每半段两份：公众号第一份是第 9 个方格，重复份是第 18 个
const COPIES = [
  ['第一份', 8],
  ['重复份', 17],
] as const

const playState = (page: Page) =>
  row(page).evaluate((el) => {
    const [animation] = el.getAnimations()
    return animation && !animation.pending ? animation.playState : null
  })

/** 打开主页，不碰任何可聚焦的东西，把指定方格拨到视口中间 */
async function open(page: Page, index: number) {
  await page.goto('/')
  await row(page).evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await expect.poll(() => playState(page)).toBe('running')
  await row(page).evaluate((el: HTMLElement, index) => {
    const item = el.children[index] as HTMLElement
    const animation = el.getAnimations()[0]
    const { duration } = animation.effect!.getTiming()
    const centre = item.offsetLeft - el.offsetLeft + item.offsetWidth / 2
    const shift = centre - document.documentElement.clientWidth / 2
    animation.currentTime = (shift / (el.scrollWidth / 2)) * Number(duration)
  }, index)
}

async function centreOf(page: Page, index: number) {
  const box = (await row(page).locator('li').nth(index).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function clickTile(page: Page, index: number) {
  // 鼠标移上去这一排就停了，再量位置
  const { x, y } = await centreOf(page, index)
  await page.mouse.move(x, y)
  await expect.poll(() => playState(page)).toBe('paused')
  const centre = await centreOf(page, index)
  await page.mouse.click(centre.x, centre.y)
}

const dialog = (page: Page) => page.getByRole('dialog', { name: '微信公众号' })
const close = (page: Page) => dialog(page).getByRole('button', { name: '关闭' })

/** close 事件比弹窗消失晚一帧；组件收到后撤掉图片 */
async function expectClosed(page: Page) {
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('dialog img')).toHaveCount(0)
}

async function expectMoving(page: Page) {
  await expect.poll(() => playState(page)).toBe('running')
  const first = row(page).locator('li').first()
  const from = (await first.boundingBox())!.x
  await expect.poll(async () => (await first.boundingBox())!.x).not.toBe(from)
}

test.describe('公众号二维码', () => {
  test.use({ locale: 'zh-CN' })

  for (const [copy, index] of COPIES) {
    for (const closer of ['关闭按钮', 'Esc']) {
      test(`公众号二维码 / 用指针打开后关闭：鼠标点${copy}，${closer}`, async ({ page }) => {
        await open(page, index)
        await clickTile(page, index)
        await expect(dialog(page)).toBeVisible()
        if (closer === 'Esc') await page.keyboard.press('Escape')
        else await close(page).click()
        await expectClosed(page)
        await page.mouse.move(0, 0)
        await expectMoving(page)
      })
    }
  }

  test('公众号二维码 / 用指针打开后关闭：暂停着的仍然暂停', async ({ page }) => {
    await open(page, 17)
    const pause = region(page).getByRole('button', { name: '暂停' })
    await pause.click()
    await expect.poll(() => playState(page)).toBe('paused')
    await clickTile(page, 17)
    await close(page).click()
    await expectClosed(page)
    await page.mouse.move(0, 0)
    await expect(region(page).getByRole('button', { name: '继续' })).toBeVisible()
    await expect.poll(() => playState(page)).toBe('paused')
  })

  for (const closer of ['关闭按钮', 'Esc']) {
    test(`公众号二维码 / 打开与关闭：键盘打开，${closer}，焦点回到方格`, async ({ page }) => {
      await open(page, 8)
      const tile = region(page).getByRole('button', { name: '微信公众号' })
      await tile.focus()
      await page.keyboard.press('Enter')
      await expect(dialog(page)).toBeVisible()
      if (closer === 'Esc') await page.keyboard.press('Escape')
      else {
        await close(page).focus()
        await page.keyboard.press('Enter')
      }
      await expectClosed(page)
      await expect(tile).toBeFocused()
      expect(await tile.evaluate((el) => el.matches(':focus-visible'))).toBe(true)
      // 键盘聚焦时这一排没有动画
      expect(await row(page).evaluate((el) => el.getAnimations().length)).toBe(0)
    })
  }
})

test.describe('公众号二维码（触屏）', () => {
  test.use({
    locale: 'zh-CN',
    viewport: { width: 375, height: 720 },
    hasTouch: true,
    isMobile: true,
  })

  for (const [copy, index] of COPIES) {
    test(`公众号二维码 / 用指针打开后关闭：手指点${copy}`, async ({ page }) => {
      await open(page, index)
      const { x, y } = await centreOf(page, index)
      await page.touchscreen.tap(x, y)
      await expect(dialog(page)).toBeVisible()
      const button = (await close(page).boundingBox())!
      await page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2)
      await expectClosed(page)
      await expectMoving(page)
    })
  }
})
