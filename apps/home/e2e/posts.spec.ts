import type { Page } from '@playwright/test'
import type { FakeBlog, Reply } from './support/fake-blog.ts'
import { expect, test } from './support/fixtures.ts'
import { ALICE, expectAccessible, recordOutput, signIn, swipe } from './support/pages.ts'
import { post } from './support/posts.ts'
import { proxyToFakeSite } from './support/webkit.ts'

const WARNING = '最近的文章没取到'

type Lang = 'zh' | 'en'

/** 博客打开作者资料后各篇的署名 */
const by = (handle: string) => ({ author: { name: '某人', handle } })
const OWNER = by('curry')

const LOCALES: Record<Lang, string> = { zh: 'zh-CN', en: 'en-US' }
const NOTES = /^(Written in Chinese|英文文章)$/

const english = (n: number, extra: Record<string, unknown> = {}) =>
  post(n, {
    title: `Sample post ${n}`,
    summary: `Sample summary ${n}.`,
    language: 'en',
    ...OWNER,
    ...extra,
  })
const chinese = (n: number) => post(n, { language: 'zh', ...OWNER })

/** 请求哪种语言给哪种 */
const byLanguage =
  (lists: Partial<Record<Lang, unknown[]>>) =>
  (language: string | null): Reply => ({ items: lists[language as Lang] ?? [] })

/** 各次请求问的语言；带作者条件的前面加上作者 */
const asked = (blog: FakeBlog) =>
  blog.requests.map((r) => {
    const query = new URL(r.url, 'https://curryxu.com').searchParams
    const author = query.get('author')
    return `${author ? `${author}:` : ''}${query.get('language')}`
  })

const headings = (page: Page) => region(page).getByRole('heading', { level: 3 })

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
    .getByRole('heading', { level: 2, name: /^(关于我|About me)$/ })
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
    blog.respond({ items: [post(1, OWNER)] })
    const output = await recordOutput(page)

    await page.goto('/', { waitUntil: 'networkidle' })
    await expect(cards(page)).toHaveCount(1)

    expect(blog.requests.map((r) => [r.method, r.url])).toEqual([
      ['GET', '/api/v1/posts?author=curry&language=zh&page_size=3'],
    ])
    expect(blog.requests[0].headers).not.toHaveProperty('cookie')
    expect(output.filter((line) => line.includes('securitypolicyviolation'))).toEqual([])
    expect(
      await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])),
    ).not.toContain('示例')
  })

  test('切换语言：换成英文文章，切回来不再请求', async ({ page, blog }) => {
    blog.respond(byLanguage({ zh: [chinese(1)], en: [english(1), english(2)] }))
    await page.goto('/', { waitUntil: 'networkidle' })
    await expect(cards(page)).toHaveCount(1)

    await page.getByRole('button', { name: 'English' }).click()
    await expect(headings(page)).toHaveText(['Sample post 1', 'Sample post 2'])
    await expect(region(page).getByText(NOTES)).toHaveCount(0)
    expect(asked(blog)).toEqual(['curry:zh', 'curry:en'])

    // 关于我 / 英文内容与中文对应：文章原文之外没有汉字
    const text = await page.locator('body').evaluate((body) => {
      const copy = body.cloneNode(true) as HTMLElement
      copy.querySelectorAll('[lang="zh-CN"]').forEach((el) => el.remove())
      return copy.textContent!
    })
    expect(text.replace('中文', '').replaceAll('小刚AI搭子', '')).not.toMatch(/\p{Script=Han}/u)

    await page.getByRole('button', { name: '中文' }).click()
    await expect(headings(page)).toHaveText(['示例：第 1 篇文章的标题'])
    expect(asked(blog)).toEqual(['curry:zh', 'curry:en'])
  })

  test('站长没有可列的文章：带作者和不带各取两种，之后不再请求', async ({ page, blog }) => {
    await page.goto('/', { waitUntil: 'networkidle' })
    await expectPlaceholder(page)
    await page.getByRole('button', { name: 'English' }).click()
    await expect(region(page)).toContainText('Posts coming soon')
    await expect(region(page)).toContainText('The first one will show up here')
    await expect(region(page).getByText(NOTES)).toHaveCount(0)
    expect(asked(blog)).toEqual(['curry:zh', 'curry:en', 'zh', 'en'])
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

for (const lang of ['zh', 'en'] as const) {
  const other = lang === 'zh' ? 'en' : 'zh'

  test.describe(`按界面语言列出：${lang}`, () => {
    test.use({ locale: LOCALES[lang] })
    const own = { zh: chinese, en: english }[lang]
    const borrowed = { zh: chinese, en: english }[other]
    const titles = {
      zh: ['示例：第 1 篇文章的标题', '示例：第 2 篇文章的标题'],
      en: ['Sample post 1', 'Sample post 2'],
    }
    const declared = { zh: 'zh-CN', en: 'en' }
    const note = { zh: '英文文章', en: 'Written in Chinese' }[lang]

    test('两种界面各列各的', async ({ page, blog }) => {
      blog.respond(byLanguage({ zh: [chinese(1), chinese(2)], en: [english(1), english(2)] }))
      await page.goto('/', { waitUntil: 'networkidle' })
      await expect(headings(page)).toHaveText(titles[lang])
      for (const heading of await headings(page).all()) {
        await expect(heading).toHaveAttribute('lang', declared[lang])
      }
      await expect(page.getByText(NOTES)).toHaveCount(0)
      expect(asked(blog)).toEqual([`curry:${lang}`])
    })

    test('没有本语言文章时列另一种：注明', async ({ page, blog }) => {
      blog.respond(byLanguage({ [other]: [borrowed(1), borrowed(2)] }))
      await page.goto('/', { waitUntil: 'networkidle' })
      await expect(headings(page)).toHaveText(titles[other])
      await expect(headings(page).first()).toHaveAttribute('lang', declared[other])
      await expect(region(page).getByText(note, { exact: true })).toBeVisible()
      expect(asked(blog)).toEqual([`curry:${lang}`, `curry:${other}`])
    })

    test('答复里混着两种语言和不认识的语言：只列本语言', async ({ page, blog }) => {
      const seen = warnings(page)
      blog.respond({ items: [post(3, { language: 'ja' }), borrowed(2), own(1)] })
      await page.goto('/', { waitUntil: 'networkidle' })
      await expect(headings(page)).toHaveText([titles[lang][0]])
      await expect(page.getByText(NOTES)).toHaveCount(0)
      expect(asked(blog)).toEqual([`curry:${lang}`])
      expect(seen).toEqual([])
    })

    // 主页可能比博客先上线：这时要和现在线上一样
    test('旧博客接口：照列，只请求一次', async ({ page, blog }) => {
      blog.respond({ items: [post(1), post(2), post(3)] })
      await page.goto('/', { waitUntil: 'networkidle' })
      await expect(cards(page)).toHaveCount(3)
      await expect(headings(page).first()).toHaveAttribute('lang', 'zh-CN')
      await expect(page.getByText(NOTES)).toHaveCount(0 + (lang === 'en' ? 1 : 0))
      if (lang === 'en') await expect(region(page).getByText('Written in Chinese')).toBeVisible()
      expect(asked(blog)).toEqual([`curry:${lang}`])
    })
  })
}

test.describe('只列站长写的', () => {
  test('别人的文章不出现：含已退出写作的人', async ({ page, blog }) => {
    // 按作者条件筛，和线上博客一样；别人的排在前面
    const all = (
      [
        [3, 'bob'],
        [4, ''],
        [1, 'curry'],
        [5, 'bob'],
        [2, 'curry'],
      ] as const
    ).map(([n, handle]) => ({ handle, item: post(n, by(handle)) }))
    blog.respond((_, author) => ({
      items: all
        .filter((entry) => !author || entry.handle === author)
        .slice(0, 3)
        .map((entry) => entry.item),
    }))
    await page.goto('/', { waitUntil: 'networkidle' })
    await expect(headings(page)).toHaveText(['示例：第 1 篇文章的标题', '示例：第 2 篇文章的标题'])
    expect(asked(blog)).toEqual(['curry:zh'])
  })

  test('带作者条件为空时，不带条件的答复里也不列别人的', async ({ page, blog }) => {
    const seen = warnings(page)
    blog.respond((_, author) => ({
      items: author ? [] : [post(3, by('bob')), post(4, by(''))],
    }))
    await page.goto('/', { waitUntil: 'networkidle' })
    await expectPlaceholder(page)
    expect(asked(blog)).toEqual(['curry:zh', 'curry:en', 'zh', 'en'])
    expect(seen).toEqual([])
  })

  test('作者资料关着：带作者条件一律为空，列出不带条件的 3 篇', async ({ page, blog }) => {
    blog.respond((_, author) => ({
      items: author ? [] : [1, 2, 3].map((n) => post(n, { author: null })),
    }))
    await page.goto('/', { waitUntil: 'networkidle' })
    await expect(cards(page)).toHaveCount(3)
    expect(asked(blog)).toEqual(['curry:zh', 'curry:en', 'zh'])
  })
})

test.describe('切换语言换文章与等待', () => {
  test('切过去再切回来：旧文章立即消失，之后出骨架', async ({ page, blog }) => {
    blog.respond((language) =>
      language === 'en' ? { items: [english(1)], delayMs: 3000 } : { items: [chinese(1)] },
    )
    await page.goto('/', { waitUntil: 'networkidle' })
    await expect(cards(page)).toHaveCount(1)

    await page.getByRole('button', { name: 'English' }).click()
    await expect(cards(page)).toHaveCount(0)
    await expect(skeletons(page)).toHaveCount(3)
    await expect(headings(page)).toHaveText(['Sample post 1'], { timeout: 10_000 })

    await page.getByRole('button', { name: '中文' }).click()
    await expect(headings(page)).toHaveText(['示例：第 1 篇文章的标题'])
    expect(asked(blog)).toEqual(['curry:zh', 'curry:en'])
  })

  test('两次都慢：从打开起 8 秒换成占位', async ({ page, blog }) => {
    const seen = warnings(page)
    blog.respond((language) => (language === 'zh' ? { delayMs: 5000 } : { hang: true }))
    const start = Date.now()
    await page.goto('/')
    await expectPlaceholder(page, 15_000)
    const elapsed = Date.now() - start
    expect(elapsed).toBeGreaterThan(7500)
    expect(elapsed).toBeLessThan(10_000)
    expect(asked(blog)).toEqual(['curry:zh', 'curry:en'])
    expect(seen).toEqual([`${WARNING}：超时`])
  })

  test('第二条请求失败：占位两句，只有一条警告', async ({ page, blog }) => {
    const seen = warnings(page)
    blog.respond((language) => (language === 'zh' ? {} : { status: 500 }))
    await page.goto('/', { waitUntil: 'networkidle' })
    await expectPlaceholder(page)
    expect(seen).toEqual([`${WARNING}：状态码 500`])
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
  for (const lang of ['zh', 'en'] as const) {
    test.describe(lang, () => {
      test.use({ locale: LOCALES[lang] })
      const other = lang === 'zh' ? 'en' : 'zh'
      const make = { zh: chinese, en: english }
      const soon = { zh: '文章即将上线', en: 'Posts coming soon' }[lang]
      const note = { zh: '英文文章', en: 'Written in Chinese' }[lang]
      const long = {
        zh: { title: '长'.repeat(100), summary: '摘'.repeat(500) },
        en: { title: 'long '.repeat(40), summary: 'summary '.repeat(100) },
      }
      const own = (items: unknown[]) => byLanguage({ [lang]: items })
      const STATES: [string, Parameters<FakeBlog['respond']>[0], string][] = [
        ['0 篇', {}, soon],
        ['1 篇', own([make[lang](1)]), '1'],
        [
          '3 篇长文',
          own([1, 2, 3].map((n) => ({ ...make[lang](n), ...long[lang] }))),
          long[lang].title.slice(0, 8),
        ],
        ['注明另一种语言', byLanguage({ [other]: [make[other](1)] }), note],
        ['取不到', { status: 500 }, soon],
      ]

      for (const colorScheme of ['light', 'dark'] as const) {
        for (const width of [320, 375, 768, 1024, 1280]) {
          test(`各种情况下面的内容都不动：${width}px ${colorScheme}`, async ({ page, blog }) => {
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
            // 先用另一种语言打开，再切回来，目标语言的请求一直不答复
            blog.respond((language) =>
              language === other ? { items: [make[other](1)] } : { hang: true },
            )
            await page.evaluate((value) => sessionStorage.setItem('visitLang', value), other)
            await page.goto('/')
            await expect(cards(page)).toHaveCount(1)
            await page.getByRole('button', { name: lang === 'zh' ? '中文' : 'English' }).click()
            await expect(cards(page)).toHaveCount(0)
            tops['切换语言等待'] = await aboutTop(page)
            await expect(skeletons(page)).toHaveCount(3)
            tops['切换语言骨架'] = await aboutTop(page)
            expect(new Set(Object.values(tops)).size, JSON.stringify(tops)).toBe(1)
          })
        }
      }
    })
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
