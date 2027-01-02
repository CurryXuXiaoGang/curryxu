import type { Locator, Page } from '@playwright/test'
import { LONG_NAME, PERSON_ID, STATS } from './support/admin-stats.ts'
import { TOTP_CODE } from './support/fake-auth/state.ts'
import { expect, test } from './support/fixtures.ts'
import { ALICE, expectAccessible, recordOutput, signIn, tabTo } from './support/pages.ts'

const ADMIN = 'https://curryxu.com/admin'
const OWNER = { ...ALICE, owner: true, totp: true }
const AT = '2027-01-01T03:04:05Z'
// 80 个字符、不带空格
const LONG = 'SuperLongTitleWithoutAnySpaces'.repeat(3).slice(0, 80)

const TODO = {
  secretary: {
    status: 'ok',
    plugins: [{ name: '喝水打卡', authorName: 'Luna', submittedAt: AT, isUpdate: false }],
    pluginsTotal: 1,
    reports: [{ name: '英语晨读', count: 2, latestAt: AT }],
    reportsTotal: 1,
  },
  blog: {
    status: 'ok',
    posts: [{ id: 'sub-1', title: LONG, penName: '小林', submittedAt: AT, isUpdate: false }],
    postsTotal: 1,
    profiles: [{ penName: '明明', proposedPenName: '阿明的笔记', submittedAt: AT }],
    profilesTotal: 1,
  },
}

/** 在当前的登录页填邮箱密码，再填验证码 */
async function submitWithCode(page: Page) {
  await page.getByLabel('邮箱').fill(ALICE.email)
  await page.getByLabel('密码', { exact: true }).fill(ALICE.password)
  await page.getByRole('button', { name: '登录' }).click()
  await page.getByLabel('验证码').fill(TOTP_CODE)
  await page.getByRole('button', { name: '登录' }).click()
}

async function signInWithCode(page: Page) {
  await page.goto('/login')
  await submitWithCode(page)
  await page.waitForURL('https://curryxu.com/')
}

const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name })

test.use({ locale: 'zh-CN' })

for (const who of ['没登录', '普通用户'] as const) {
  test(`别人打开后台页面看到页面不存在：${who}`, async ({ page, auth }) => {
    if (who === '普通用户') {
      auth.seedUser(ALICE)
      await signIn(page)
    }
    const response = await page.goto('/admin')

    expect(response!.status()).toBe(200)
    await expect(heading(page, '页面不存在')).toBeVisible()
    await expect(page).toHaveTitle('页面不存在')
    await expect(page.locator('body')).toHaveText('页面不存在回到主页')
    await expect(page.getByRole('link')).toHaveCount(1)
    await expect(page.getByRole('link', { name: '回到主页' })).toHaveAttribute('href', '/')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex')
    await expectAccessible(page, who)
  })
}

test('回复到达前页面正文为空', async ({ page, auth }) => {
  auth.fault('auth/admin/todo', { status: 200, delayMs: 3000 })
  await page.goto('/admin')
  await expect.poll(() => auth.requests.some((r) => r.op === 'auth/admin/todo')).toBe(true)

  expect(await page.locator('body').innerText()).toBe('')
  await expect(heading(page, '页面不存在')).toBeVisible()
})

test('没开启两步验证的所有者：链接带到登录页提示先开启', async ({ page, auth }) => {
  auth.seedUser({ ...OWNER, totp: false })
  await signIn(page)
  await page.goto('/admin')

  await expect(heading(page, '需要两步验证')).toBeVisible()
  await expectAccessible(page, '两步验证提示')
  await page.getByRole('link', { name: '去完成两步验证' }).click()

  await expect(page).toHaveURL(`https://curryxu.com/login?mfa=1&next=${encodeURIComponent(ADMIN)}`)
  await expect(page.getByRole('main').locator('a[href^="/account"]')).toBeVisible()
})

test('本次登录没过两步验证：输对验证码回到后台看到清单', async ({ page, auth }) => {
  auth.seedUser(OWNER)
  auth.setTodo(TODO)
  await signInWithCode(page)
  auth.forgetSecondFactor()
  await page.goto('/admin')

  await page.getByRole('link', { name: '去完成两步验证' }).click()
  await submitWithCode(page)

  await page.waitForURL(ADMIN)
  await expect(page.getByRole('list', { name: '我的秘书的待处理' })).toContainText('喝水打卡')
})

test('后台连不上时如实说明，重试后显示清单', async ({ page, auth }) => {
  auth.seedUser(OWNER)
  auth.setTodo(TODO)
  await signInWithCode(page)
  auth.fault('auth/admin/todo', { status: 503 })
  await page.goto('/admin')

  await expect(heading(page, '暂时打不开')).toBeVisible()
  await expect(page.getByText('页面不存在')).toHaveCount(0)
  await expectAccessible(page, '暂时打不开')
  await page.getByRole('button', { name: '重试' }).click()

  await expect(heading(page, '有 4 件事等你处理')).toBeVisible()
})

test('后台不进导航与搜索：普通用户的主页与账号页没有指向后台的链接', async ({ page, auth }) => {
  auth.seedUser(ALICE)
  await signIn(page)
  for (const path of ['/', '/account']) {
    await page.goto(path, { waitUntil: 'networkidle' })
    await expect(page.locator('a[href*="/admin"]')).toHaveCount(0)
  }
})

test('后台不进导航与搜索：所有者只有账号页那一个', async ({ page, auth }) => {
  auth.seedUser(OWNER)
  await signInWithCode(page)
  await page.goto('/', { waitUntil: 'networkidle' })
  await expect(page.locator('a[href*="/admin"]')).toHaveCount(0)
  await page.goto('/account', { waitUntil: 'networkidle' })
  await expect(page.locator('a[href*="/admin"]')).toHaveCount(1)
  await expect(page.locator('a[href*="/admin"]')).toHaveText('管理后台')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`后台在手机和键盘上可用：320px（${colorScheme}）`, async ({ page, auth }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    auth.seedUser(OWNER)
    auth.setTodo(TODO)
    await signInWithCode(page)
    await page.goto('/admin')

    await expect(heading(page, '有 4 件事等你处理')).toBeVisible()
    await expect(page.getByText(LONG)).toBeVisible()
    await expectAccessible(page, `320px ${colorScheme}`)
    await tabTo(page, '刷新')
    const order = ['去审核', '去看看', '打开插件审核页', '用户反馈和程序错误']
    for (const name of [...order, '去审核', '去审核', '打开博客后台']) await tabTo(page, name)
  })
}

test('只用键盘打开一条的处理链接', async ({ page, auth }) => {
  auth.seedUser(OWNER)
  auth.setTodo(TODO)
  await signInWithCode(page)
  await page.goto('/admin')
  await expect(heading(page, '有 4 件事等你处理')).toBeVisible()
  // 博客不在本次测试里：只看去了哪个地址
  await page.route('https://blog.curryxu.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>blog</title>' }),
  )

  // 前面两块里秘书在先：越过它的链接，到博客的第一条
  await tabTo(page, '用户反馈和程序错误')
  await tabTo(page, '去审核')
  await page.keyboard.press('Enter')

  await expect(page).toHaveURL('https://blog.curryxu.com/write/admin/review?id=sub-1')
})

/** 按 Tab 直到焦点落在这个元素上；经过的每个控件都要有焦点环 */
async function tabOnto(page: Page, target: Locator) {
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab')
    await expect(page.locator(':focus')).toHaveCSS('outline-style', 'solid')
    if (await target.evaluate((el) => el === document.activeElement)) return
  }
  throw new Error(`按 Tab 到不了 ${target}`)
}

const section = (page: Page, name: string) => page.getByRole('heading', { level: 2, name })

async function openStats(page: Page, auth: { seedUser: (user: typeof OWNER) => void }) {
  auth.seedUser(OWNER)
  await signInWithCode(page)
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`总览、名单、一个人在 320px 上不横向滚动，axe 无严重问题（${colorScheme}）`, async ({
    page,
    auth,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    auth.setStats(STATS)
    await openStats(page, auth)

    await page.goto('/admin#overview')
    await expect(section(page, '秘书：大家几点在用')).toBeVisible()
    await page.getByRole('button', { name: '近 90 天' }).click()
    await expect(page.getByText('这 90 天新增 6 人')).toBeVisible()
    // 展开表格以后也不能把页面撑宽
    for (const summary of await page.locator('summary').all()) await summary.click()
    await expectAccessible(page, `总览 ${colorScheme}`)

    await page.getByRole('link', { name: '用户', exact: true }).click()
    await expect(page.getByRole('button', { name: LONG_NAME })).toBeVisible()
    await expectAccessible(page, `名单 ${colorScheme}`)

    await page.getByRole('button', { name: '小林' }).click()
    await expect(heading(page, '小林')).toBeVisible()
    await expectAccessible(page, `一个人 ${colorScheme}`)
  })
}

test('只用键盘：范围、图、表、标签、点人、返回；编号只在请求正文里', async ({ page, auth }) => {
  auth.setStats(STATS)
  await openStats(page, auth)
  const seen = await recordOutput(page)
  await page.goto('/admin')
  await expect(section(page, '秘书：大家几点在用')).toBeVisible()
  await tabTo(page, '近 7 天')
  await page.keyboard.press('Enter')
  await expect(page.getByText('这 7 天新增 6 人')).toBeVisible()

  await tabOnto(page, page.getByRole('group', { name: /^秘书：每天多少人用/ }))
  await page.keyboard.press('Home')
  await expect(page.getByText(/^12 月 25 日：\d+ 人$/)).toBeVisible()
  await tabTo(page, '看表格：秘书：每天多少人用')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('table').first()).toBeVisible()

  await tabOnto(page, page.getByRole('group', { name: /^秘书：大家几点在用/ }))
  await page.keyboard.press('ArrowRight')
  await expect(page.getByText(/^周一 1 点：\d+ 人$/)).toBeVisible()

  await tabTo(page, '用户', 'Shift+Tab')
  await page.keyboard.press('Enter')
  // 名单出来以后再按：没出来时标签后面没有可聚焦的东西，焦点会跑出页面
  await expect(page.getByRole('region', { name: '用户名单' })).toBeVisible()
  await tabOnto(page, page.getByRole('region', { name: '用户名单' }))
  await tabTo(page, '小林')
  await page.keyboard.press('Enter')
  await expect(heading(page, '小林')).toBeFocused()
  await expect(page).toHaveURL(`${ADMIN}#users`)

  await page.goBack()
  await expect(page.getByRole('button', { name: '小林' })).toBeFocused()

  const posted = auth.requests.filter((r) => r.op === 'auth/admin/user')
  expect(posted.map((r) => r.body)).toEqual([{ id: PERSON_ID }])
  const kept = await page.evaluate(() =>
    JSON.stringify([history.state, { ...localStorage }, { ...sessionStorage }]),
  )
  expect([...seen, kept].filter((line) => line.includes(PERSON_ID))).toEqual([])
})

test('刷新停在原页；详情页刷新回名单', async ({ page, auth }) => {
  auth.setStats(STATS)
  await openStats(page, auth)
  await page.goto('/admin#users')
  await page.getByRole('button', { name: '小林' }).click()
  await expect(heading(page, '小林')).toBeVisible()

  await page.reload()

  await expect(page.getByRole('region', { name: '用户名单' })).toBeVisible()
  await expect(page).toHaveURL(`${ADMIN}#users`)
})

test('主页下载的脚本里没有后台和图表的代码', async ({ page, auth }) => {
  auth.setStats(STATS)
  await openStats(page, auth)
  const scripts: Promise<string>[] = []
  page.on('response', (response) => {
    if (response.url().endsWith('.js')) scripts.push(response.text())
  })
  const loaded = async () => (await Promise.all(scripts)).join('')

  await page.goto('/', { waitUntil: 'networkidle' })
  expect(await loaded()).not.toContain('大家几点在用')

  // 反过来确认这个办法查得到
  await page.goto('/admin#overview', { waitUntil: 'networkidle' })
  expect(await loaded()).toContain('大家几点在用')
})

test('名单：长昵称不把别的列挤出去', async ({ page, auth }) => {
  auth.setStats(STATS)
  await openStats(page, auth)
  await page.goto('/admin#users')
  const region = page.getByRole('region', { name: '用户名单' })
  await expect(region).toBeVisible()
  // 电脑上六列一次看全
  expect(await region.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)

  // 手机上第二列露在框里，看得出可以往右滚
  await page.setViewportSize({ width: 320, height: 640 })
  const second = await page.getByRole('columnheader', { name: '注册' }).boundingBox()
  const frame = await region.boundingBox()
  expect(second!.x).toBeLessThan(frame!.x + frame!.width - 24)
})

/** 被裁掉的文字：超出了某个不可滚动的祖先框或页面左右边缘。只给读屏的内容不算 */
function clippedText(page: Page) {
  return page.evaluate(() => {
    const found: string[] = []
    const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement!
      const text = node.textContent!.trim()
      if (!text || !el.checkVisibility() || getComputedStyle(el).clipPath === 'inset(50%)') continue
      const range = document.createRange()
      range.selectNodeContents(node)
      const rects = [...range.getClientRects()]
      // 能横向滚动的框里，超出的部分滚过去就看得到
      let scrolls = false
      for (let box: Element | null = el; box && !scrolls; box = box.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(box)
        scrolls = overflowX === 'auto' || overflowX === 'scroll'
        if (scrolls) break
        const frame = box.getBoundingClientRect()
        const page = box === document.documentElement
        const left = page ? 0 : frame.left
        const right = page ? box.clientWidth : frame.right
        const hidesX = page || overflowX !== 'visible'
        const hidesY = !page && overflowY !== 'visible'
        if (
          rects.some(
            (r) =>
              (hidesX && (r.left < left - 1 || r.right > right + 1)) ||
              (hidesY && (r.top < frame.top - 2 || r.bottom > frame.bottom + 2)),
          )
        ) {
          found.push(text.slice(0, 30))
          break
        }
      }
    }
    return found
  })
}

test('浏览器字号放大到 200%：四页不横向滚动，文字不被裁掉', async ({ page, auth }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  auth.setTodo(TODO)
  auth.setStats(STATS)
  await openStats(page, auth)
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.fontSize = '32px'
    })
  })
  const check = async (name: string) => {
    await expect(page.locator('html')).toHaveCSS('font-size', '32px')
    await expectAccessible(page, `200% ${name}`)
    expect.soft(await clippedText(page), `200% ${name} 被裁掉的文字`).toEqual([])
  }

  await page.goto('/admin')
  await expect(page.getByText(LONG)).toBeVisible()
  await expect(section(page, '秘书：大家几点在用')).toBeVisible()
  await check('总览')

  await page.getByRole('link', { name: '用户', exact: true }).click()
  await expect(page.getByRole('button', { name: LONG_NAME })).toBeVisible()
  await check('名单')

  await page.getByRole('button', { name: '小林' }).click()
  await expect(heading(page, '小林')).toBeVisible()
  await check('一个人')
})

/** 页眉、页脚、跳到正文链接各有几个 */
async function chromeCount(page: Page) {
  return [
    await page.getByRole('banner').count(),
    await page.getByRole('contentinfo').count(),
    await page.getByRole('link', { name: '跳到正文' }).count(),
  ]
}

for (const width of [390, 1440]) {
  test(`后台和主页用同一个页眉和页脚：账号和浏览器是英文时仍是中文（${width}px）`, async ({
    page,
    auth,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    auth.seedUser({ ...OWNER, language: 'en' })
    auth.setTodo(TODO)
    await signInWithCode(page)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'languages', { get: () => ['en-US'] })
    })
    await page.goto('/admin', { waitUntil: 'networkidle' })

    const header = page.getByRole('banner')
    if (width < 768) await header.getByRole('button', { name: '菜单' }).click()
    for (const name of ['博客', '我的秘书', '每日 AI 新闻', '账号']) {
      await expect(header.getByRole('link', { name }).first()).toBeVisible()
    }
    await expect(header.getByRole('button', { name: /English|中文/ })).toHaveCount(0)
    await expect(page.getByRole('contentinfo')).toContainText('回到顶部')
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await expectAccessible(page, `页眉页脚 ${width}`)
  })
}

test('身份确认之前与别人：没有页眉、页脚和跳到正文链接', async ({ page, auth }) => {
  auth.fault('auth/admin/todo', { status: 200, delayMs: 3000 })
  await page.goto('/admin')
  await expect.poll(() => auth.requests.some((r) => r.op === 'auth/admin/todo')).toBe(true)
  expect(await chromeCount(page)).toEqual([0, 0, 0])
  await expect(heading(page, '页面不存在')).toBeVisible()
  expect(await chromeCount(page)).toEqual([0, 0, 0])

  auth.seedUser(OWNER)
  await signInWithCode(page)
  auth.fault('auth/admin/todo', { status: 503 })
  await page.goto('/admin')
  await expect(heading(page, '暂时打不开')).toBeVisible()
  expect(await chromeCount(page)).toEqual([0, 0, 0])
})

const box = async (target: Locator) => (await target.boundingBox())!

for (const width of [1440, 1920]) {
  test(`后台铺满屏幕：${width}px 总览、用户、一个用户左右只留页边距，与页眉对齐`, async ({
    page,
    auth,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    auth.setStats(STATS)
    auth.setTodo(TODO)
    await openStats(page, auth)

    const check = async (name: string) => {
      const title = page.getByRole('heading', { level: 1 })
      await expect(title).toBeVisible()
      const site = await box(page.getByRole('banner').getByRole('link', { name: 'curryxu' }))
      // 页眉最右边的是导航里的账号入口
      const account = await box(page.getByRole('banner').getByRole('link', { name: '账号' }))
      const head = await box(page.getByRole('navigation', { name: '后台的页面' }).locator('../..'))
      const refresh = await box(page.getByRole('button', { name: '刷新' }))
      expect.soft(site.x, `${name} 站名左边`).toBe(24)
      expect.soft((await box(title)).x, `${name} 大标题左边`).toBe(24)
      expect.soft(head.x + head.width, `${name} 内容右边`).toBe(width - 24)
      expect.soft(refresh.x + refresh.width, `${name} 刷新靠右`).toBeCloseTo(width - 24, 0)
      expect.soft(account.x + account.width, `${name} 页眉右边`).toBeCloseTo(width - 24, 0)
    }

    await page.goto('/admin')
    await expect(section(page, '秘书：大家几点在用')).toBeVisible()
    await check('总览')
    // 两个站左右各一半
    const panel = (name: string) =>
      box(page.getByRole('heading', { level: 2, name, exact: true }).locator('../..'))
    const [secretary, blog] = [await panel('我的秘书'), await panel('博客')]
    expect(blog.y).toBe(secretary.y)
    expect(blog.width).toBeCloseTo(secretary.width, 0)
    expect(blog.x + blog.width).toBeCloseTo(width - 24, 0)
    const tops = await page
      .locator('main dl > div')
      .evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().top))
    expect(tops).toHaveLength(4)
    expect(new Set(tops).size).toBe(1)
    const first = await box(section(page, '秘书：每天多少人用'))
    const second = await box(section(page, '博客：每天多少次阅读'))
    expect(second.y).toBe(first.y)

    await page.getByRole('link', { name: '用户', exact: true }).click()
    await expect(page.getByRole('button', { name: '小林' })).toBeVisible()
    await check('用户')
    const table = await box(page.getByRole('table'))
    expect(table.width).toBeGreaterThan(width - 150)

    await page.getByRole('button', { name: '小林' }).click()
    await expect(heading(page, '小林')).toBeVisible()
    await check('一个用户')
    const columns = await Promise.all(
      ['使用习惯', '最近 7 天做了什么', '博客'].map((name) => box(section(page, name))),
    )
    expect(columns[1].x).toBeGreaterThan(columns[0].x)
    expect(columns[2].x).toBeGreaterThan(columns[1].x)
  })
}

const FULL = STATS.overview(30)
const NO_BLOG = { ...FULL.blog, daily: [], since: null, views: 0, topPosts: [] }
const NO_SECRETARY = { ...FULL.secretary, daily: [], actions: [], hours: [] }
const GAPS = {
  博客没数: { blog: NO_BLOG },
  秘书没数: { secretary: NO_SECRETARY },
  两个都没数: { blog: NO_BLOG, secretary: NO_SECRETARY },
  博客没接上: { blog: { status: 'not_ready' } },
  秘书读不出来: { secretary: { status: 'unavailable' } },
  只缺格子图: { secretary: { ...FULL.secretary, hours: [] } },
}

test('没有数的图合成说明卡：1280、1440、1920 下各种缺法每一行都排满', async ({ page, auth }) => {
  auth.setStats(STATS)
  await openStats(page, auth)
  for (const [name, over] of Object.entries(GAPS)) {
    auth.setStats({ ...STATS, overview: () => ({ ...FULL, ...over }) })
    await page.goto('/admin')
    await expect(page.getByText('注册用户')).toBeVisible()
    for (const width of [1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 })
      const rows = await page.locator('main dl + div').evaluate((grid) => {
        const right = new Map<number, number>()
        for (const cell of grid.children) {
          const rect = cell.getBoundingClientRect()
          const top = Math.round(rect.top)
          right.set(top, Math.max(right.get(top) ?? 0, rect.right))
        }
        const edge = grid.getBoundingClientRect().right
        return [...right.values()].map((value) => Math.round(edge - value))
      })
      expect.soft(rows, `${name} ${width}px 每行右边的空`).toEqual(rows.map(() => 0))
    }
  }
})

test('总览不等统计：统计很慢时两个站的事已经列出', async ({ page, auth }) => {
  auth.setTodo(TODO)
  await openStats(page, auth)
  auth.fault('auth/admin/overview', { status: 200, delayMs: 8000 })
  await page.goto('/admin')

  await expect(page.getByRole('list', { name: '博客的待处理' })).toBeVisible()
  await expect(page.getByText('注册用户')).toHaveCount(0)
})

test('两个站的空块：图标和说明从分隔线下面排起，两块一样高', async ({ page, auth }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const empty = {
    secretary: { status: 'ok', plugins: [], pluginsTotal: 0, reports: [], reportsTotal: 0 },
    blog: { status: 'ok', posts: [], postsTotal: 0, profiles: [], profilesTotal: 0 },
  }
  auth.setTodo(empty)
  await openStats(page, auth)
  for (const [name, todo] of Object.entries({
    博客还没接上: { ...empty, blog: { status: 'not_ready' } },
    秘书读不出来: { ...empty, secretary: { status: 'unavailable' } },
  })) {
    auth.setTodo(todo)
    await page.goto('/admin')
    await expect(page.getByRole('heading', { level: 2, name: '博客', exact: true })).toBeVisible()
    // 图标和说明各自的上边
    for (const part of [':scope > span', ':scope > p']) {
      const tops: number[] = []
      for (const site of ['我的秘书', '博客']) {
        const panel = page.getByRole('heading', { name: site, exact: true }).locator('../..')
        tops.push(
          await panel
            .locator('div:has(> p > strong)')
            .locator(part)
            .evaluate((el) => Math.round(el.getBoundingClientRect().top)),
        )
      }
      expect.soft(tops[0], `${name} ${part}`).toBe(tops[1])
    }
  }
})

test('手机上清单里的日期和时分不拆开：390、320px', async ({ page, auth }) => {
  // 笔名一个比一个长，总有几条正好在日期中间换行
  const posts = Array.from({ length: 12 }, (_, i) => ({
    id: `sub-${i}`,
    title: '周末做的桌面天气屏',
    penName: '南'.repeat(i + 1),
    submittedAt: AT,
    isUpdate: false,
  }))
  auth.setTodo({ ...TODO, blog: { ...TODO.blog, posts, postsTotal: posts.length } })
  await openStats(page, auth)
  await page.goto('/admin')
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    const split = await page.getByRole('list', { name: '博客的待处理' }).evaluate((list) => {
      const walker = document.createTreeWalker(list, NodeFilter.SHOW_TEXT)
      const found: string[] = []
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        // 今年的不写年份
        const match = /(\d{4}-)?\d{2}-\d{2} \d{2}:\d{2}/.exec(node.textContent!)
        if (!match) continue
        const range = document.createRange()
        range.setStart(node, match.index)
        range.setEnd(node, match.index + match[0].length)
        const tops = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)))
        if (tops.size > 1) found.push(node.textContent!)
      }
      return found
    })
    expect.soft(split, `${width}px 拆开的日期`).toEqual([])
  }
})

test('手机上切换、按钮和链接至少 44px 高', async ({ page, auth }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  auth.setTodo(TODO)
  auth.setStats(STATS)
  await openStats(page, auth)
  await page.goto('/admin')
  await expect(section(page, '秘书：大家几点在用')).toBeVisible()

  const short = await page
    .getByRole('main')
    .locator('nav a, button, section a, summary')
    .evaluateAll((els) =>
      els.filter((el) => el.getBoundingClientRect().height < 43.5).map((el) => el.textContent),
    )
  expect(short).toEqual([])
})

test('其他页面的宽度不变：离开后台后上限回到原样', async ({ page, auth }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  auth.setTodo(TODO)
  await openStats(page, auth)
  await page.goto('/admin')
  await expect(heading(page, '有 4 件事等你处理')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-wide')

  // 页眉的链接会整页重载，标记自然没了；用站内跳转才验得到离开时撤掉
  await page.evaluate(() => {
    document.body.dataset.sameDocument = ''
    history.pushState(null, '', '/')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page).toHaveURL('https://curryxu.com/')
  await expect(page.locator('html')).not.toHaveAttribute('data-wide')
  await expect(page.locator('body')).toHaveAttribute('data-same-document')
  const site = await box(page.getByRole('banner').getByRole('link', { name: 'curryxu' }))
  expect(site.x).toBe((1440 - 1200) / 2 + 24)
})

test('跳到正文与回到顶部：留在原来的标签、页码和人', async ({ page, auth }) => {
  await page.setViewportSize({ width: 1280, height: 400 })
  auth.setStats(STATS)
  auth.setTodo(TODO)
  await openStats(page, auth)
  const skip = page.getByRole('link', { name: '跳到正文' })
  const toTop = page.getByRole('contentinfo').getByRole('link', { name: '回到顶部' })
  const scrollY = () => page.evaluate(() => window.scrollY)

  const check = async (title: string) => {
    await expect(heading(page, title)).toBeVisible()
    const url = page.url()

    await skip.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(url)
    await expect(heading(page, title)).toBeVisible()
    await expect(page.getByRole('main')).toBeFocused()

    await toTop.scrollIntoViewIfNeeded()
    expect(await scrollY()).toBeGreaterThan(0)
    await toTop.click()
    await expect.poll(scrollY).toBe(0)
    await expect(page).toHaveURL(url)
    await expect(heading(page, title)).toBeVisible()
    // 和回到页面开头一样：下一个 Tab 从第一个链接起
    await page.keyboard.press('Tab')
    await expect(skip).toBeFocused()
  }

  await page.goto('/admin#overview')
  await expect(section(page, '秘书：大家几点在用')).toBeVisible()
  await check('有 4 件事等你处理')

  await page.goto('/admin#users')
  await expect(page.getByRole('button', { name: '小林' })).toBeVisible()
  await check('用户')

  await page.getByRole('button', { name: '小林' }).click()
  await expect(section(page, '使用习惯')).toBeVisible()
  await check('小林')
})
