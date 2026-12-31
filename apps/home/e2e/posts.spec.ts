import type { Page } from '@playwright/test'
import type { Reply } from './support/fake-blog.ts'
import { expect, test } from './support/fixtures.ts'
import { ALICE, expectAccessible, recordOutput, signIn, swipe } from './support/pages.ts'
import { post } from './support/posts.ts'
import { proxyToFakeSite } from './support/webkit.ts'

const WARNING = '最近的文章没取到'

const region = (page: Page) => page.getByRole('region', { name: /^(最近的文章|Latest posts)$/ })
const items = (page: Page) => region(page).getByRole('listitem')
const cards = (page: Page) => region(page).getByRole('link')
const skeletons = (page: Page) => region(page).locator('[data-skeleton]')

/** 本页面写的那条警告；浏览器自己记的网络错误不算 */
function warnings(page: Page) {
  const seen: string[] = []
  page.on('console', (message) => {
    if (message.text().startsWith(WARNING)) seen.push(message.text())
  })
  return seen
}

async function expectPlaceholder(page: Page, timeout?: number) {
  await expect(region(page)).toContainText('文章即将上线', { timeout })
  await expect(region(page)).toContainText('第一篇写好后，会出现在这里')
  await expect(cards(page)).toHaveCount(0)
  await expect(region(page).getByRole('button')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
}

const boxes = async (page: Page) =>
  Promise.all((await items(page).all()).map(async (item) => (await item.boundingBox())!))

/** 内容区宽度：标题所在行的宽度 */
const contentWidth = (page: Page) =>
  region(page).evaluate((el) => {
    const style = getComputedStyle(el)
    return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
  })

/** 「关于我」标题到页面顶部的距离 */
const aboutTop = (page: Page) =>
  page
    .getByRole('heading', { level: 2, name: '关于我' })
    .evaluate((el) => el.getBoundingClientRect().top + window.scrollY)

test.use({ locale: 'zh-CN' })

test.beforeEach(async ({ context, browserName }) => {
  if (browserName === 'webkit') await proxyToFakeSite(context)
})

test.describe('最近的文章列表', () => {
  test('三篇：等宽等高并排，顺序一致', async ({ page, blog }) => {
    blog.respond({ items: [post(1), post(2), post(3)] })
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await expect(items(page)).toHaveCount(3)
    const [a, b, c] = await boxes(page)
    // 三栏均分会有百分之几像素的取整
    for (const other of [b, c]) {
      expect(other.width).toBeCloseTo(a.width, 0)
      expect([other.height, other.y]).toEqual([a.height, a.y])
    }
    expect(a.x).toBeLessThan(b.x)
    expect(b.x).toBeLessThan(c.x)
    await expect(cards(page).first()).toContainText('示例：第 1 篇')
    await expect(cards(page).last()).toContainText('示例：第 3 篇')
  })

  for (const count of [1, 2]) {
    test(`一篇或两篇：${count} 篇从左排起，各占一栏`, async ({ page, blog }) => {
      blog.respond({ items: [post(1), post(2)].slice(0, count) })
      await page.setViewportSize({ width: 1280, height: 720 })
      await page.goto('/')
      await expect(items(page)).toHaveCount(count)
      const column = ((await contentWidth(page)) - 2 * 16) / 3
      const left = (await page.getByRole('heading', { name: '最近的文章' }).boundingBox())!.x
      const found = await boxes(page)
      expect(found[0].x).toBeCloseTo(left, 0)
      for (const box of found) expect(box.width).toBeCloseTo(column, 0)
    })
  }

  for (const width of [320, 768, 1024]) {
    test(`${width}px：页面没有横向滚动条`, async ({ page, blog }) => {
      blog.respond({
        items: [
          post(1, { title: 'x'.repeat(200), summary: `https://example.com/${'y'.repeat(300)}` }),
          post(2),
          post(3),
        ],
      })
      await page.setViewportSize({ width, height: 720 })
      await page.goto('/')
      await expect(items(page)).toHaveCount(3)
      await expectAccessible(page, `${width}px`)
    })
  }

  test.describe('手机', () => {
    test.use({ viewport: { width: 375, height: 720 }, hasTouch: true })

    test('手机左右滑动：第二格露出一部分，划得动，页面不横向滚动', async ({
      page,
      blog,
      browserName,
    }) => {
      // 划动手势靠 Chromium 的调试协议发出
      test.skip(browserName === 'webkit')
      blog.respond({ items: [post(1), post(2), post(3)] })
      await page.goto('/')
      await expect(items(page)).toHaveCount(3)
      await region(page).evaluate((el) => el.scrollIntoView())
      const list = region(page).getByRole('list')
      const [first, second] = await boxes(page)
      const edge = (await list.boundingBox())!
      expect(second.x).toBeLessThan(edge.x + edge.width)
      expect(second.x + second.width).toBeGreaterThan(375)

      const y = first.y + first.height / 2
      await swipe(page, { x: 320, y }, { x: 40, y })
      await expect.poll(() => list.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100)
      await expectAccessible(page, '375px')
    })

    test('手机上用 Tab 依次聚焦：格子滚进视口，焦点环不被裁掉', async ({
      page,
      blog,
      browserName,
    }) => {
      // Safari 默认只有 Option+Tab 才停在链接上
      const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
      blog.respond({ items: [post(1), post(2), post(3)] })
      await page.goto('/')
      await expect(items(page)).toHaveCount(3)
      await cards(page).first().focus()
      for (const index of [0, 1, 2]) {
        const link = cards(page).nth(index)
        await expect(link).toBeFocused()
        await expect(link).toBeInViewport({ ratio: 1 })
        await expect(link).toHaveCSS('outline-width', '2px')
        // 焦点环在格子外 4px，滚动容器要给它留出这个位置
        const clipped = () =>
          link.evaluate((el) => {
            const box = el.getBoundingClientRect()
            const view = el.closest('ul')!.getBoundingClientRect()
            return [box.left - view.left, box.top - view.top, view.bottom - box.bottom].filter(
              (space) => space < 3.5,
            )
          })
        await expect.poll(clipped).toEqual([])
        await page.keyboard.press(tab)
      }
    })
  })
})

test.describe('文章格子内容', () => {
  test('日期与链接：点格子任意处在当前标签页打开', async ({ page, context, blog }) => {
    blog.respond({ items: [post(1)] })
    await page.goto('/')
    await expect(cards(page)).toContainText('2026-12-28')
    await cards(page).click({ position: { x: 8, y: 8 } })
    await page.waitForURL('https://blog.curryxu.com/posts/p1/')
    expect(context.pages()).toHaveLength(1)
  })

  for (const width of [375, 1280]) {
    test(`过长与空摘要：${width}px`, async ({ page, blog }) => {
      blog.respond({
        items: [
          post(1, { title: '长'.repeat(100), summary: '摘'.repeat(500) }),
          post(2, { summary: '' }),
        ],
      })
      await page.setViewportSize({ width, height: 720 })
      await page.goto('/')
      await expect(items(page)).toHaveCount(2)
      const lines = (selector: string) =>
        cards(page)
          .first()
          .locator(selector)
          .evaluate((el) => ({
            lines: Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)),
            cut: el.scrollHeight > el.clientHeight,
            ellipsis: getComputedStyle(el).webkitLineClamp,
          }))
      expect(await lines('h3')).toEqual({ lines: 2, cut: true, ellipsis: '2' })
      expect(await lines('p')).toEqual({ lines: 3, cut: true, ellipsis: '3' })
      await expect(cards(page).last().locator('p')).toHaveCount(0)
      const [first, second] = await boxes(page)
      expect(second.height).toBe(first.height)
    })
  }

  test('有封面地址或标签文字：没有图片请求，标题原样显示', async ({ page, blog }) => {
    const requests: string[] = []
    page.on('request', (request) => requests.push(request.url()))
    blog.respond({
      items: [post(1, { title: '<b>x</b>', coverImageUrl: 'https://blog.curryxu.com/c.png' })],
    })
    await page.goto('/', { waitUntil: 'networkidle' })
    await expect(cards(page).getByRole('heading')).toHaveText('<b>x</b>')
    await expect(region(page).locator('img, b')).toHaveCount(0)
    expect(requests.filter((url) => url.endsWith('/c.png'))).toEqual([])
  })
})

test.describe('向博客取文章', () => {
  test('请求的样子：一条 GET，没有 Cookie 和预检，策略不拦', async ({ page, auth, blog }) => {
    auth.seedUser(ALICE)
    await signIn(page)
    await page.waitForLoadState('networkidle')
    expect((await page.context().cookies()).map((cookie) => cookie.name)).toContain('cx_access')
    blog.reset()
    blog.respond({ items: [post(1)] })
    const output = await recordOutput(page)

    await page.goto('/', { waitUntil: 'networkidle' })
    await expect(cards(page)).toHaveCount(1)

    expect(blog.requests.map((r) => [r.method, r.url])).toEqual([
      ['GET', '/api/v1/posts?page_size=3'],
    ])
    expect(blog.requests[0].headers).not.toHaveProperty('cookie')
    expect(output.filter((line) => line.includes('securitypolicyviolation'))).toEqual([])
    expect(
      await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])),
    ).not.toContain('示例')
  })

  test('切换语言：文章仍在，不再请求；英文页注明是中文', async ({ page, blog }) => {
    blog.respond({ items: [post(1), post(2), post(3)] })
    await page.goto('/', { waitUntil: 'networkidle' })
    await expect(cards(page)).toHaveCount(3)
    await expect(page.getByText('Written in Chinese')).toHaveCount(0)

    await page.getByRole('button', { name: 'English' }).click()
    await expect(region(page).getByText('Written in Chinese')).toBeVisible()
    await expect(cards(page)).toHaveCount(3)
    await expect(cards(page).first().getByRole('heading')).toHaveAttribute('lang', 'zh-CN')
    expect(blog.requests).toHaveLength(1)

    // 关于我 / 英文内容与中文对应：文章原文之外没有汉字
    const text = await page.locator('body').evaluate((body) => {
      const copy = body.cloneNode(true) as HTMLElement
      copy.querySelectorAll('[lang="zh-CN"]').forEach((el) => el.remove())
      return copy.textContent!
    })
    expect(text.replace('中文', '').replaceAll('小刚AI搭子', '')).not.toMatch(/\p{Script=Han}/u)
  })

  test('指向别处的地址：按取不到处理', async ({ page, blog }) => {
    const seen = warnings(page)
    blog.respond({ items: [post(1, { url: 'https://evil.test/a' })] })
    await page.goto('/')
    await expectPlaceholder(page)
    await expect(page.locator('a[href*="evil.test"]')).toHaveCount(0)
    expect(seen).toEqual([`${WARNING}：格式不对`])
  })
})

test.describe('还没有文章与取不到', () => {
  // 这两种地址的来源在浏览器里也算博客；Node 对 filesystem: 的算法不同，只有这里测得到
  for (const url of [
    'blob:https://blog.curryxu.com/abc',
    'filesystem:https://blog.curryxu.com/temporary/a',
  ]) {
    test(`不是 https 的地址按取不到处理：${url.split(':')[0]}`, async ({ page, blog }) => {
      const seen = warnings(page)
      blog.respond({ items: [post(1, { url })] })
      await page.goto('/', { waitUntil: 'networkidle' })
      await expectPlaceholder(page)
      expect(seen).toEqual([`${WARNING}：格式不对`])
    })
  }

  test('空列表：两句占位，不警告', async ({ page }) => {
    const seen = warnings(page)
    await page.goto('/', { waitUntil: 'networkidle' })
    await expectPlaceholder(page)
    expect(seen).toEqual([])
  })

  for (const [name, reply, reason] of [
    ['博客报错', { status: 500 }, '状态码 500'],
    ['格式不对', { raw: { type: 'text/html', body: '<!doctype html>' } }, '格式不对'],
    ['没有跨域头', { cors: false }, '网络或被拦'],
  ] as const) {
    test(name, async ({ page, blog }) => {
      const seen = warnings(page)
      blog.respond(reply)
      await page.goto('/', { waitUntil: 'networkidle' })
      await expectPlaceholder(page)
      expect(seen).toEqual([`${WARNING}：${reason}`])
    })
  }

  test('被拦下：页面其他部分照常', async ({ page }) => {
    const seen = warnings(page)
    await page.route('https://blog.curryxu.com/**', (route) => route.abort())
    await page.goto('/', { waitUntil: 'networkidle' })
    await expectPlaceholder(page)
    await expect(page.getByRole('banner').getByRole('link', { name: '登录' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    for (const name of ['在这些平台找到我', '关于我']) {
      await expect(page.getByRole('region', { name })).toBeVisible()
    }
    expect(seen).toEqual([`${WARNING}：网络或被拦`])
  })

  test('慢于一秒：先出骨架，再换成格子', async ({ page, blog }) => {
    blog.respond({ items: [post(1), post(2), post(3)], delayMs: 3000 })
    await page.goto('/')
    await expect(skeletons(page)).toHaveCount(3)
    await expect(cards(page)).toHaveCount(3, { timeout: 10_000 })
    await expect(skeletons(page)).toHaveCount(0)
  })

  test('八秒不答复：占位两句，一条警告', async ({ page, blog }) => {
    const seen = warnings(page)
    blog.respond({ hang: true })
    await page.goto('/')
    await expect(skeletons(page)).toHaveCount(3)
    await expectPlaceholder(page, 15_000)
    expect(seen).toEqual([`${WARNING}：超时`])
  })
})

test.describe('文章区高度不变', () => {
  const STATES: [string, Reply, string][] = [
    ['0 篇', {}, '文章即将上线'],
    ['1 篇', { items: [post(1)] }, '示例：第 1 篇'],
    [
      '3 篇长文',
      {
        items: [1, 2, 3].map((n) =>
          post(n, { title: '长'.repeat(100), summary: '摘'.repeat(500) }),
        ),
      },
      '长长长',
    ],
    ['取不到', { status: 500 }, '文章即将上线'],
  ]

  for (const colorScheme of ['light', 'dark'] as const) {
    for (const width of [320, 375, 768, 1024, 1280]) {
      test(`五种情况下面的内容都不动：${width}px ${colorScheme}`, async ({ page, blog }) => {
        await page.emulateMedia({ colorScheme })
        await page.setViewportSize({ width, height: 800 })
        const tops: Record<string, number> = {}
        blog.respond({ hang: true })
        await page.goto('/')
        tops['等待'] = await aboutTop(page)
        await expect(skeletons(page)).toHaveCount(3)
        tops['骨架'] = await aboutTop(page)
        for (const [name, reply, text] of STATES) {
          blog.respond(reply)
          await page.goto('/')
          await expect(region(page)).toContainText(text)
          tops[name] = await aboutTop(page)
        }
        expect(new Set(Object.values(tops)).size, JSON.stringify(tops)).toBe(1)
      })
    }
  }

  for (const width of [375, 1280]) {
    test(`直接打开关于我：文章出现前后位置相同（${width}px）`, async ({ page, blog }) => {
      blog.respond({ items: [post(1), post(2), post(3)], delayMs: 3000 })
      await page.setViewportSize({ width, height: 720 })
      await page.goto('/#about')
      const title = page.getByRole('heading', { level: 2, name: '关于我' })
      await expect(title).toBeInViewport()
      const before = (await title.boundingBox())!.y
      await expect(cards(page)).toHaveCount(3, { timeout: 10_000 })
      expect((await title.boundingBox())!.y).toBe(before)
    })
  }
})

test.describe('外观与小屏可访问', () => {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`有文章与没有文章的检查：${colorScheme}`, async ({ page, blog }) => {
      await page.emulateMedia({ colorScheme })
      for (const width of [375, 1280]) {
        await page.setViewportSize({ width, height: 800 })
        for (const [name, list] of [
          ['0 篇', []],
          ['3 篇', [post(1), post(2), post(3)]],
        ] as const) {
          blog.respond({ items: [...list] })
          await page.goto('/', { waitUntil: 'networkidle' })
          await expectAccessible(page, `${name} ${width}px`)
        }
      }
    })
  }
})

test('下线后刷新：列表里没有下线的文章', async ({ page, blog }) => {
  blog.respond({ items: [post(1), post(2)] })
  await page.goto('/')
  await expect(cards(page)).toHaveCount(2)
  blog.respond({ items: [post(2)] })
  await page.reload()
  await expect(cards(page)).toHaveCount(1)
  await expect(region(page)).not.toContainText('示例：第 1 篇')
})
