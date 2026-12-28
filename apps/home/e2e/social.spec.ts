import type { Locator, Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { expectAccessible } from './support/pages.ts'
import { SOCIAL_FIXTURE } from './support/social-fixture.ts'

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
  'YouTube @example',
  '微信视频号 小刚AI搭子',
  '微信公众号 小刚AI搭子',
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
    await page.route('**/fixture-*.png', (route) =>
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
    // 可访问描述在 inline-block 两侧会多出空格，核对段落文字
    await expect(dialog(page).locator('p')).toHaveText('用微信扫一扫，或在微信里搜「小刚AI搭子」')
    const qr = dialog(page).getByRole('img', { name: '公众号二维码' })
    await expect(qr).toBeVisible()
    await expect
      .poll(() => qr.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0)
    await expectAccessible(page, '二维码弹窗')

    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    await expectFocusedFullyVisible(page, '微信公众号 小刚AI搭子')
    await expect(wechat(page)).toBeFocused()

    // close 事件比弹窗消失晚一帧；组件收到后撤掉图片，这时再按回车
    await expect(page.locator('dialog img')).toHaveCount(0)

    // 关闭按钮同样把焦点送回来
    await page.keyboard.press('Enter')
    await close(page).focus()
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeHidden()
    await expectFocusedFullyVisible(page, '微信公众号 小刚AI搭子')
  })

  test('公众号二维码 / 视频号的弹窗', async ({ page }) => {
    await page.goto('/')
    await expectMoving(page)
    await pause(page).focus()
    for (let i = 0; i < NAMES.length - 1; i++) await page.keyboard.press('Tab')
    await expect(region(page).getByRole('button', { name: '微信视频号' })).toBeFocused()
    await page.keyboard.press('Enter')

    const popup = page.getByRole('dialog', { name: '微信视频号' })
    await expect(popup.locator('p')).toHaveText('用微信扫一扫，或在微信里搜「小刚AI搭子」')
    const qr = popup.getByRole('img', { name: '视频号二维码' })
    await expect
      .poll(() => qr.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0)
    await expectAccessible(page, '视频号弹窗')

    await page.keyboard.press('Escape')
    await expect(popup).toBeHidden()
    await expectFocusedFullyVisible(page, '微信视频号 小刚AI搭子')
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

test.describe('自媒体滚动可停（触屏划动）', () => {
  test.use({
    locale: 'zh-CN',
    viewport: { width: 375, height: 720 },
    hasTouch: true,
    isMobile: true,
  })

  type Point = { x: number; y: number }

  /** 经 CDP 走浏览器自己的触摸输入管线：touch-action、滚动和点按都由浏览器决定 */
  async function swipe(page: Page, from: Point, to: Point) {
    const cdp = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    await send('touchStart', [from])
    for (let i = 1; i <= 20; i++) {
      await send('touchMove', [
        { x: from.x + ((to.x - from.x) * i) / 20, y: from.y + ((to.y - from.y) * i) / 20 },
      ])
    }
    await send('touchEnd', [])
    await cdp.detach()
  }

  /** 打开主页，把这一排放到屏幕中间，记下点击次数（不真的打开新标签页） */
  async function open(page: Page) {
    await page.goto('/')
    await row(page).evaluate((el) => {
      el.scrollIntoView({ block: 'center' })
      el.dataset.clicks = '0'
      el.addEventListener('click', (event) => {
        if (!(event.target as Element).closest('a')) return
        event.preventDefault()
        el.dataset.clicks = String(Number(el.dataset.clicks) + 1)
      })
    })
    await expectMoving(page)
    const box = (await row(page).boundingBox())!
    return box.y + box.height / 2
  }

  const resume = (page: Page) => region(page).getByRole('button', { name: '继续' })

  /** 动画走到的位置，像素；半段长度是一个周期 */
  const offset = (page: Page) =>
    row(page).evaluate((el: HTMLElement) => {
      const animation = el.getAnimations()[0]
      const { duration } = animation.effect!.getTiming()
      const half = el.offsetWidth / 2
      return { at: ((Number(animation.currentTime) / Number(duration)) % 1) * half, half }
    })

  /** 视口里这一排从左到右都有方格，空当不超过方格间距 */
  async function expectNoBlank(page: Page) {
    const gaps = await row(page).evaluate((el) => {
      let covered = 0
      const found: number[] = []
      for (const item of el.children) {
        const { left, right } = item.getBoundingClientRect()
        if (right <= covered) continue
        if (left - covered > 13 && covered < 375) found.push(left - covered)
        covered = right
      }
      if (covered < 375 - 13) found.push(375 - covered)
      return found
    })
    expect(gaps).toEqual([])
  }

  async function expectNoPageScrollbar(page: Page) {
    expect(
      await page.evaluate(() => [
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
        window.scrollX,
      ]),
    ).toEqual([0, 0])
  }

  test('自媒体滚动可停 / 触屏划动：横向划动停住并跟手，点「继续」才再动', async ({ page }) => {
    const y = await open(page)
    const before = await x(firstTile(page))

    await swipe(page, { x: 330, y }, { x: 80, y })

    await expect(resume(page)).toBeVisible()
    await expectPlayState(page, 'paused')
    // 手指走了 250px，起手识别用掉一小段；其间自动移动不到 30px
    const moved = before - (await x(firstTile(page)))
    expect(moved).toBeGreaterThan(200)
    expect(moved).toBeLessThan(290)
    await expectStill(page)
    await expect(row(page)).toHaveAttribute('data-clicks', '0')
    await expectNoPageScrollbar(page)

    // 从停住的位置接着走，不跳回
    const stopped = (await offset(page)).at
    await resume(page).tap()
    await expectMoving(page)
    const resumed = (await offset(page)).at
    expect(resumed - stopped).toBeGreaterThanOrEqual(0)
    expect(resumed - stopped).toBeLessThan(100)
  })

  test('自媒体滚动可停 / 触屏划动：划过首尾接缝两个方向都不留空白', async ({ page }) => {
    const y = await open(page)
    await swipe(page, { x: 200, y }, { x: 180, y })
    await expectPlayState(page, 'paused')
    const { half } = await offset(page)

    // 停在开头往右划、停在末尾往左划，各自绕到另一头
    for (const [start, from, to] of [
      [20, 60, 340],
      [half - 20, 340, 60],
    ]) {
      await row(page).evaluate((el: HTMLElement, at) => {
        const animation = el.getAnimations()[0]
        const { duration } = animation.effect!.getTiming()
        animation.currentTime = (at / (el.offsetWidth / 2)) * Number(duration)
      }, start)
      for (let i = 0; i < 3; i++) {
        const was = (await offset(page)).at
        await swipe(page, { x: from, y }, { x: to, y })
        // 手指往左，位置增大；按半段长度取模
        const travelled = ((((await offset(page)).at - was) * Math.sign(from - to)) % half) + half
        expect(travelled % half).toBeGreaterThan(230)
        expect(travelled % half).toBeLessThanOrEqual(280)
        await expectNoBlank(page)
      }
    }
    await expectNoPageScrollbar(page)
  })

  test('自媒体滚动可停 / 触屏划动：竖向划动仍滚动页面，不停住', async ({ page }) => {
    const y = await open(page)
    const top = await page.evaluate(() => window.scrollY)

    await swipe(page, { x: 200, y }, { x: 190, y: y - 250 })

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(top + 100)
    await expectMoving(page)
    await expect(pause(page)).toBeVisible()
  })

  test('自媒体滚动可停 / 触屏划动：划过之后点一下仍能打开链接和二维码', async ({ page }) => {
    await page.route('**/fixture-qr.png', (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"/>',
      }),
    )
    const y = await open(page)
    await swipe(page, { x: 330, y }, { x: 80, y })
    await expectPlayState(page, 'paused')

    // 划动停在哪取决于划动前自动走了多久，固定坐标可能落在方格间隙里：量一个完整露出的链接方格
    const target = await row(page).evaluate((el, y) => {
      const box = [...el.querySelectorAll('a')]
        .map((a) => a.getBoundingClientRect())
        .find(({ left, right }) => left >= 0 && right <= window.innerWidth)!
      const x = box.left + box.width / 2
      const events: string[] = []
      for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click']) {
        el.addEventListener(type, (event) => {
          events.push(`${type}:${(event.target as Element).tagName}`)
          el.dataset.events = events.join(' ')
        })
      }
      const hit = document.elementFromPoint(x, y)
      return {
        x,
        y,
        hit: hit?.closest('a, button')?.outerHTML.slice(0, 120) ?? hit?.tagName,
        rowLeft: el.getBoundingClientRect().left,
      }
    }, y)
    await page.touchscreen.tap(target.x, y)
    // 失败时带出点击位置命中的元素、这一排的位置和收到的事件
    await expect
      .poll(() =>
        row(page).evaluate((el, target) => {
          const { clicks, events } = (el as HTMLElement).dataset
          return clicks === '1' ? 'clicked' : JSON.stringify({ clicks, events, ...target })
        }, target),
      )
      .toBe('clicked')

    // 把公众号方格拨到视口中间
    await row(page).evaluate((el: HTMLElement) => {
      const animation = el.getAnimations()[0]
      const { duration } = animation.effect!.getTiming()
      const item = el.children[8] as HTMLElement
      const shift = item.offsetLeft - el.offsetLeft + item.offsetWidth / 2 - 187
      animation.currentTime = (shift / (el.offsetWidth / 2)) * Number(duration)
    })
    await page.touchscreen.tap(187, y)
    await expect(page.getByRole('dialog', { name: '微信公众号' })).toBeVisible()
  })

  test('自媒体滚动可停 / 触屏划动：手指抖动 12px 仍算点按，打开链接且不停住', async ({ page }) => {
    const y = await open(page)
    await swipe(page, { x: 200, y }, { x: 188, y })
    await expect(row(page)).toHaveAttribute('data-clicks', '1')
    await expectMoving(page)
    await expect(pause(page)).toBeVisible()
  })
})

test.describe('自媒体滚动可停（鼠标拖动）', () => {
  test.use({ locale: 'zh-CN' })

  test('自媒体滚动可停 / 触屏划动：鼠标按住拖动不改变行为', async ({ page }) => {
    await page.goto('/')
    await row(page).evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await expectMoving(page)
    const box = (await row(page).boundingBox())!
    const y = box.y + box.height / 2

    await page.mouse.move(900, y)
    await expectPlayState(page, 'paused')
    const from = await x(firstTile(page))
    await page.mouse.down()
    await page.mouse.move(300, y, { steps: 10 })
    expect(await x(firstTile(page))).toBe(from)
    await page.mouse.up()

    await expect(pause(page)).toBeVisible()
    await page.mouse.move(0, 0)
    await expectMoving(page)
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

test.describe('公众号二维码：名字不断行', () => {
  test.use({ locale: 'zh-CN' })

  test.beforeEach(async ({ page }) => {
    await page.route('**/fixture-*.png', (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"/>',
      }),
    )
    // 方格停住不动才能聚焦后按回车
    await page.emulateMedia({ reducedMotion: 'reduce' })
  })

  /** 打开弹窗，返回说明段落 */
  async function openDialog(page: Page, tile: RegExp) {
    await page.getByRole('button', { name: tile }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toBeVisible()
    return page.getByRole('dialog').locator('p')
  }

  const overflow = (page: Page) =>
    page.getByRole('dialog').evaluate((el) => el.scrollWidth - el.clientWidth)

  /** 按文字位置选中左引号到右引号量尺寸，不依赖里面怎么分元素 */
  const measureName = (hint: Locator) =>
    hint.evaluate((el) => {
      const text = el.textContent!
      const range = document.createRange()
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      const start = text.search(/[「“]/)
      const end = text.search(/[」”]/) + 1
      let seen = 0
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const next = seen + node.textContent!.length
        if (start >= seen && start < next) range.setStart(node, start - seen)
        if (end > seen && end <= next) range.setEnd(node, end - seen)
        seen = next
      }
      const box = range.getBoundingClientRect()
      const dialog = el.closest('dialog')!.getBoundingClientRect()
      return {
        height: box.height,
        fontSize: parseFloat(getComputedStyle(el).fontSize),
        inside: box.left >= dialog.left && box.right <= dialog.right,
      }
    })

  const TILES = {
    公众号: { 中文: /^微信公众号/, 英文: /^WeChat(?! Channels)/ },
    视频号: { 中文: /^微信视频号/, 英文: /^WeChat Channels/ },
  }

  for (const [platform, width] of [
    ['公众号', 320],
    ['公众号', 375],
    ['视频号', 320],
    ['视频号', 375],
  ] as const) {
    for (const lang of ['中文', '英文'] as const) {
      test(`弹窗里的公众号名字不断行 / 窄屏中英文都不断开：${platform} ${width}px ${lang}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 640 })
        await page.goto('/')
        if (lang === '英文') await page.getByRole('button', { name: 'English' }).click()
        const hint = await openDialog(page, TILES[platform][lang])
        await expect(hint).toContainText('小刚AI搭子')

        const { height, fontSize } = await measureName(hint)
        // 没找到引号时选区是空的，高度为 0
        expect(height).toBeGreaterThan(0)
        expect(height).toBeLessThanOrEqual(2 * fontSize)
        expect(await overflow(page)).toBeLessThanOrEqual(0)
      })
    }
  }

  for (const platform of ['公众号', '视频号'] as const) {
    test(`弹窗里的公众号名字不断行 / 字号放大到放不下：${platform}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await page.goto('/')
      const hint = await openDialog(page, TILES[platform].中文)
      await expect(hint).toContainText('小刚AI搭子')

      // 32px 时整块还放得进一行，48px 才真的放不下
      for (const rootSize of [32, 48]) {
        // 经 CSSOM 设置，不受 style-src 'self' 限制
        await page.evaluate(
          (size) => (document.documentElement.style.fontSize = `${size}px`),
          rootSize,
        )
        const { height, fontSize, inside } = await measureName(hint)
        if (rootSize === 48) expect(height).toBeGreaterThan(2 * fontSize)
        // 文字内容在 DOM 里不等于看得见，量位置
        expect(inside, `${rootSize}px`).toBe(true)
        expect(await overflow(page), `${rootSize}px`).toBeLessThanOrEqual(0)
      }
    })
  }
})

test.describe('自媒体图标按需加载', () => {
  test.use({ locale: 'zh-CN' })

  // 只认平台图标，别处的 svg 不算
  const ICON =
    /\/assets\/(douyin|xiaohongshu|facebook|instagram|telegram|x|youtube|wechat-channels|wechat)(-dark)?-[\w-]{8}\.svg$/

  function iconRequests(page: Page) {
    const urls = new Set<string>()
    page.on('request', (request) => {
      if (ICON.test(request.url())) urls.add(request.url())
    })
    return urls
  }

  const scrollToRow = (page: Page) =>
    row(page).evaluate((el) => el.scrollIntoView({ block: 'center' }))

  /** 没画出来的图标个数，连重复的方格一起数 */
  const blankIcons = (page: Page) =>
    row(page).evaluate(
      (el) => [...el.querySelectorAll('img')].filter((image) => image.naturalWidth === 0).length,
    )

  /** 全部图标的可见性与占位尺寸，去重 */
  const iconBoxes = (page: Page) =>
    row(page).evaluate((el) => [
      ...new Set(
        [...el.querySelectorAll('img')].map((image) => {
          const { width, height } = image.getBoundingClientRect()
          return `${getComputedStyle(image).visibility} ${Math.round(width)}x${Math.round(height)}`
        }),
      ),
    ])

  async function openFarAbove(page: Page) {
    await page.setViewportSize({ width: 375, height: 400 })
    await page.goto('/', { waitUntil: 'networkidle' })
    expect(await region(page).evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThan(600)
  }

  test('自媒体图标按需加载 / 离得远时不请求', async ({ page }) => {
    const requests = iconRequests(page)
    await openFarAbove(page)
    expect([...requests]).toEqual([])
    // 还没给 src 的图标看不见（不露出破图框），位置照占
    expect(await iconBoxes(page)).toEqual(['hidden 36x36'])

    // 同一个过滤条件滚近后认得出全部 9 个，上面的 0 才算数
    await scrollToRow(page)
    await expect.poll(() => requests.size).toBe(9)
    await expect.poll(() => iconBoxes(page)).toEqual(['visible 36x36'])
  })

  test('自媒体图标按需加载 / 滚近后移动中的方格都有图标', async ({ page }) => {
    await openFarAbove(page)
    await scrollToRow(page)
    await row(page).evaluate((el) => {
      const animation = el.getAnimations()[0]
      animation.currentTime = Number(animation.effect!.getTiming().duration) / 2
    })
    await expect(row(page).locator('img')).toHaveCount(36)
    await expect.poll(() => blankIcons(page)).toBe(0)
  })

  test('自媒体图标按需加载 / 图标取不到', async ({ page }) => {
    let failed = 0
    await page.route(ICON, (route) => {
      failed++
      return route.abort()
    })
    // 方格指向站外，打开的新页面由测试应答
    await page
      .context()
      .route('https://example.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: '' }),
      )
    await openFarAbove(page)
    await scrollToRow(page)
    await expect.poll(() => failed).toBe(NAMES.length)

    const { 'wechat-channels': channels, wechat, ...links } = SOCIAL_FIXTURE
    const urls = Object.values(links).map((link) => link.url)
    for (const [index, name] of NAMES.entries()) {
      // 视频号和公众号排在最后，是按钮；其余是链接
      const isLink = index < urls.length
      const tile = region(page).getByRole(isLink ? 'link' : 'button', { name, exact: true })
      await expect(tile.getByText(name.split(' ')[0], { exact: true })).toBeVisible()
      // 聚焦后这一排停住，回车就是访客的打开动作
      await tile.focus()
      if (isLink) {
        const opened = page.waitForEvent('popup')
        await page.keyboard.press('Enter')
        const popup = await opened
        await expect(popup).toHaveURL(urls[index])
        await popup.close()
      } else {
        await page.keyboard.press('Enter')
        const { handle } = name.startsWith('微信视频号') ? channels! : wechat!
        await expect(page.getByRole('dialog')).toContainText(handle!)
        // 模态弹窗开着时下一个方格聚焦不了
        await page.keyboard.press('Escape')
        await expect(page.getByRole('dialog')).toBeHidden()
      }
    }
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('自媒体图标按需加载：打开就在屏幕里时不用滚动', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1600 })
    await page.goto('/')
    await expect(row(page)).toBeInViewport()
    await expect.poll(() => blankIcons(page)).toBe(0)
  })
})
