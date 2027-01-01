import type { Locator, Page } from '@playwright/test'
import { TOTP_CODE } from './support/fake-auth/state.ts'
import { expect, test } from './support/fixtures.ts'
import { ALICE, expectAccessible, overlaps, signIn, tabTo } from './support/pages.ts'

const LOGIN = 'https://curryxu.com/login?next=https%3A%2F%2Fcurryxu.com%2Faccount'
const count = (auth: { requests: { op: string }[] }, op: string) =>
  auth.requests.filter((request) => request.op === op).length

test.beforeEach(({ auth }) => {
  auth.seedUser(ALICE)
})

test.describe('中文', () => {
  test.use({ locale: 'zh-CN' })

  test('账号页与退出：未登录访问账号页', async ({ page }) => {
    await page.goto('/account')
    await page.waitForURL(LOGIN)
    await expect(page.getByLabel('密码', { exact: true })).toBeVisible()
    await expect(page.locator('body')).not.toContainText(/alice|小艾|注销账号/)
  })

  test('账号页与退出：从账号页修改密码', async ({ page }) => {
    await signIn(page)
    await page.goto('/account')
    await page.getByRole('link', { name: '修改密码' }).click()
    await page.waitForURL('https://curryxu.com/forgot-password')
    await expect(page.getByRole('button', { name: '重置密码' })).toBeVisible()
  })

  test('账号页与退出：退出登录后再打开账号页要登录', async ({ page, context }) => {
    await signIn(page)
    await page.goto('/account')
    await page.getByRole('button', { name: '退出登录' }).click()
    await page.waitForURL('https://curryxu.com/')
    expect(await context.cookies()).toEqual([])
    await page.goto('/account')
    await page.waitForURL(LOGIN)
  })

  test('账号页与退出：状态查询失败', async ({ page, auth }) => {
    await signIn(page)
    // 主页页眉的查询先发完；账号页的页眉和正文各查一次
    await page.waitForLoadState('networkidle')
    auth.fault('auth/session', { status: 500 }, 2)
    await page.goto('/account')
    await expect(page.getByRole('alert')).toHaveText(/服务暂时不可用，请稍后重试/)
    await expect(page).toHaveURL('https://curryxu.com/account')
    await page.getByRole('button', { name: '重试' }).click()
    await expect(page.getByText(ALICE.nickname)).toBeVisible()
  })

  test('注销账号需二次确认：确认后注销', async ({ page, context, auth }) => {
    await signIn(page)
    expect((await context.cookies()).map(({ name }) => name).sort()).toEqual([
      'cx_access',
      'cx_refresh',
    ])
    await page.goto('/account')
    await page.getByRole('button', { name: '注销账号' }).click()
    await expect(page.getByRole('heading', { name: '确认注销账号' })).toBeFocused()
    expect(count(auth, 'auth/account/delete')).toBe(0)
    await page.getByRole('button', { name: '确认注销' }).click()

    await page.waitForURL('https://curryxu.com/?notice=account-deleted')
    await expect(page.getByText('账号已注销。')).toBeVisible()
    expect(await context.cookies()).toEqual([])
    expect(count(auth, 'auth/account/delete')).toBe(1)
  })

  test('注销账号需二次确认：取消', async ({ page, auth }) => {
    await signIn(page)
    await page.goto('/account')
    await page.getByRole('button', { name: '注销账号' }).click()
    await page.getByRole('button', { name: '取消' }).click()
    await expect(page.getByRole('heading', { name: '确认注销账号' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '注销账号' })).toBeFocused()
    expect(count(auth, 'auth/account/delete')).toBe(0)
  })

  test('注销账号需二次确认：注销失败后仍为登录状态', async ({ page, auth }) => {
    await page.setViewportSize({ width: 375, height: 480 })
    await signIn(page)
    await page.goto('/account')
    await page.getByRole('button', { name: '注销账号' }).click()
    auth.fault('auth/account/delete', { status: 500 })
    await page.getByRole('button', { name: '确认注销' }).click()
    const panel = page.getByRole('region', { name: '确认注销账号' })
    await expect(panel.getByRole('alert')).toHaveText(/注销失败，请稍后重试/)
    await expect(panel.getByRole('alert')).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: '确认注销' })).toBeInViewport({ ratio: 1 })

    await page.reload()
    await expect(page.getByText(ALICE.nickname)).toBeVisible()
    await page.getByRole('button', { name: '注销账号' }).click()
    await page.getByRole('button', { name: '确认注销' }).click()
    await page.waitForURL('https://curryxu.com/?notice=account-deleted')
  })
})

test.describe('账号页给所有者一个进后台的按钮', () => {
  test.use({ locale: 'zh-CN' })

  test('所有者点进后台：没过两步验证也有按钮', async ({ page, auth }) => {
    const owner = { ...ALICE, email: 'owner@example.com', owner: true }
    auth.seedUser(owner)
    await signIn(page, owner)
    await page.goto('/account')
    const link = page.getByRole('link', { name: '管理后台' })
    await expect(link).toBeVisible()
    const entry = await box(link)
    const signOut = await box(page.getByRole('button', { name: '退出登录' }))
    expect(entry.bottom).toBeLessThan(signOut.top)
    expect(entry.width).toBe(signOut.width)
    await expect(link).toHaveCSS('text-decoration-line', 'none')
    await expectAccessible(page, '所有者的账号页')

    await link.click()
    await page.waitForURL('https://curryxu.com/admin')
  })

  test('别人：没有按钮，也不请求后台接口', async ({ page, auth }) => {
    await signIn(page)
    await page.goto('/account', { waitUntil: 'networkidle' })
    await expect(page.getByRole('button', { name: '退出登录' })).toBeVisible()
    await expect(page.locator('a[href*="/admin"]')).toHaveCount(0)
    await expect(page.getByText('管理后台')).toHaveCount(0)
    expect(auth.requests.filter((request) => request.op.includes('admin'))).toEqual([])
  })
})

async function box(locator: Locator) {
  const found = await locator.boundingBox()
  expect(found).not.toBeNull()
  const { x, y, width, height } = found!
  return { left: x, right: x + width, top: y, bottom: y + height, width }
}

test.describe('账号页的版式与入口', () => {
  test.use({ locale: 'zh-CN' })

  const SITES = [
    { tile: /^我的秘书\s*用说话/, url: 'https://mysecretary.curryxu.com/' },
    { tile: /文章和笔记$/, url: 'https://blog.curryxu.com/' },
  ]

  test('账号页布局与可访问性：电脑与手机', async ({ page }) => {
    await signIn(page)
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/account')
    const name = page.getByRole('heading', { name: ALICE.nickname })
    const signOut = page.getByRole('button', { name: '退出登录' })
    const tile = page.getByRole('link', { name: SITES[0].tile })
    const security = page.getByRole('heading', { name: '登录和安全' })
    const agreements = page.getByRole('heading', { name: '协议和数据' })

    // 名片在左，内容在右，两栏顶部并排
    await expect(tile).toBeVisible()
    const content = await box(tile)
    expect((await box(signOut)).right).toBeLessThan(content.left)
    expect(content.top).toBeLessThan((await box(name)).top)
    expect((await box(security)).left).toBeGreaterThan((await box(signOut)).right)

    await page.setViewportSize({ width: 390, height: 844 })
    const order = [name, signOut, tile, security, agreements]
    // 换视口后版式不是立刻换完的：整组量、整组核对，直到同一版式下全部成立
    await expect(async () => {
      const boxes = await Promise.all(order.map(box))
      for (let i = 1; i < boxes.length; i++) {
        expect(boxes[i].top).toBeGreaterThanOrEqual(boxes[i - 1].bottom)
        expect(boxes[i].left).toBeLessThan(195)
      }
    }).toPass()
  })

  test('账号页修改昵称：电脑上「取消」「保存」在同一行', async ({ page }) => {
    await signIn(page)
    for (const width of [768, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/account')
      await page.getByRole('button', { name: '修改昵称' }).click()
      const [cancel, save] = await Promise.all(
        ['取消', '保存'].map((name) => box(page.getByRole('button', { name }))),
      )
      expect(save.top).toBe(cancel.top)
      expect(save.left).toBeGreaterThan(cancel.right)
    }
  })

  test('账号页的站点入口：去两个站', async ({ page, context }) => {
    await signIn(page)
    for (const { tile, url } of SITES) {
      await page.goto('/account')
      await page.getByRole('link', { name: tile }).click()
      await page.waitForURL(url)
      // 当前标签页打开
      expect(context.pages()).toHaveLength(1)
    }
  })

  test('账号页的站点入口：只用键盘', async ({ page }) => {
    await signIn(page)
    for (const { tile, url } of SITES) {
      await page.goto('/account')
      await expect(page.getByRole('link', { name: tile })).toBeVisible()
      // tabTo 同时核对经过的每一项都有 2px 实线焦点环
      await tabTo(page, tile)
      await page.keyboard.press('Enter')
      await page.waitForURL(url)
    }
  })

  test('账号页修改昵称：保存成功，刷新后仍是新名', async ({ page, auth }) => {
    await signIn(page)
    await page.goto('/account')
    await page.getByRole('button', { name: '修改昵称' }).click()
    await page.getByLabel('昵称').fill('阿明')
    const refreshes = count(auth, 'auth/refresh')
    await page.getByRole('button', { name: '保存' }).click()
    await expect(page.getByText('昵称已保存')).toBeVisible()
    await expect(page.getByRole('heading', { name: '阿明' })).toBeVisible()
    await expect(page.getByText('阿', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '修改昵称' })).toBeFocused()
    await expect.poll(() => count(auth, 'auth/refresh')).toBe(refreshes + 1)

    await page.reload()
    await expect(page.getByRole('heading', { name: '阿明' })).toBeVisible()
  })

  test('账号页缺少数据时的显示：旧版认证服务', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await signIn(page)
    // 直接给出旧版的回复，不经 route.fetch：它不认本机的域名指向
    await page.route('**/api/auth/session', (route) =>
      route.fulfill({
        json: {
          status: 'active',
          user: { id: '10001', email: ALICE.email, nickname: ALICE.nickname },
        },
      }),
    )
    await page.goto('/account')
    await expect(page.getByRole('heading', { name: ALICE.nickname })).toBeVisible()
    for (const { tile } of SITES) {
      await expect(page.getByRole('link', { name: tile })).toBeVisible()
    }
    const main = page.getByRole('main')
    for (const name of ['修改密码', '用户协议', '隐私政策']) {
      await expect(main.getByRole('link', { name })).toBeVisible()
    }
    await expect(page.getByRole('button', { name: '退出登录' })).toBeEnabled()
    await expect(page.getByRole('button', { name: '注销账号' })).toBeEnabled()
    await expect(main).not.toContainText(/注册于|上次修改|还没改过|已同意|修改昵称|两步验证/)
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('账号页布局与可访问性：头像里的字撑不出圆框', async ({ page, auth }) => {
    // 零宽连接符把一串表情连成一个字素：没有对应合字时，它们并排画出来
    const nickname = Array(10).fill('👨').join('\u200d')
    auth.seedUser({ ...ALICE, nickname })
    await signIn(page)
    const avatar = page.getByRole('main').locator('span[aria-hidden="true"]').first()
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/account')
      await expect(avatar).toHaveText(nickname)
      const size = await box(avatar)
      expect(size.width, `${width}px 圆框宽高相等`).toBe(size.bottom - size.top)
      await expect(avatar).toHaveCSS('overflow', 'hidden')
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, `${width}px 横向溢出`).toBeLessThanOrEqual(0)
    }
  })

  test('恢复码未确认时：离开本页的链接看上去不可点，保存后恢复', async ({ page, auth }) => {
    await signIn(page)
    // 协议过期时才有「去确认」，五个链接一次测全
    auth.setTermsVersion('2026-12-26')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/account')
    const main = page.getByRole('main')
    const links = [
      ...SITES.map(({ tile }) => main.getByRole('link', { name: tile })),
      ...['用户协议', '隐私政策', '去确认'].map((name) => main.getByRole('link', { name })),
    ]
    const looks = () =>
      Promise.all(
        links.map((link) =>
          link.evaluate((el) => {
            const { color, cursor } = getComputedStyle(el)
            return { color, cursor }
          }),
        ),
      )
    await page.getByRole('button', { name: '开启', exact: true }).click()
    await page.locator('[name=totp-password]').fill(ALICE.password)
    await page.getByRole('button', { name: '下一步' }).click()
    await page.locator('[name=totp-code]').fill(TOTP_CODE)
    await expect(links[0]).toBeVisible()
    const usual = await looks()
    for (const { cursor } of usual) expect(cursor).toBe('pointer')

    await page.getByRole('button', { name: '开启', exact: true }).click()
    const saved = page.getByRole('button', { name: '我已保存' })
    await expect(saved).toBeVisible()
    for (const [i, link] of links.entries()) {
      await expect(link).toHaveAttribute('aria-disabled', 'true')
      await expect(link).toHaveCSS('cursor', 'default')
      await expect(link).not.toHaveCSS('color', usual[i].color)
    }

    await saved.click()
    await expect(saved).toHaveCount(0)
    await expect.poll(looks).toEqual(usual)
  })

  test('账号页的协议状态 / 需要重新确认：电脑上提示和按钮同一行，手机上下排', async ({
    page,
    auth,
  }) => {
    await signIn(page)
    auth.setTermsVersion('2026-12-26')
    await page.setViewportSize({ width: 768, height: 900 })
    await page.goto('/account')
    const notice = page.getByText('协议有更新，确认后才能继续使用三个站。')
    const review = page.getByRole('link', { name: '去确认' })
    const agreements = page.getByRole('region', { name: '协议和数据' })
    for (const width of [768, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(review).toBeVisible()
      await expect(async () => {
        const [text, button, content] = await Promise.all([notice, review, agreements].map(box))
        expect(button.top).toBeLessThan(text.bottom)
        expect(button.bottom).toBeGreaterThan(text.top)
        expect(button.left).toBeGreaterThanOrEqual(text.right)
        // 右对齐到内容右缘，宽度随文字
        expect(Math.abs(button.right - content.right)).toBeLessThanOrEqual(1)
        expect(button.width).toBeLessThan(160)
      }).toPass()
    }

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(async () => {
      const [text, button] = await Promise.all([notice, review].map(box))
      expect(button.top).toBeGreaterThanOrEqual(text.bottom)
      expect(button.width).toBeGreaterThan(300)
    }).toPass()
  })
})

/** 长 60 个字符的邮箱 */
const LONG = { ...ALICE, email: `${'a'.repeat(48)}@example.com` }

const COPY = {
  'zh-CN': {
    email: '邮箱',
    password: '密码',
    signIn: '登录',
    edit: '修改昵称',
    cancel: '取消',
    remove: '注销账号',
    removeTitle: '确认注销账号',
    removeBlog: '想保留文章，请先在博客退出写作',
    removePlugin: '您上架到「我的秘书」插件市场的插件也会停用，已经装了的人不能再使用。',
    turnOn: '开启',
    next: '下一步',
    saved: '我已保存',
    enabled: '两步验证 已开启',
    review: '去确认',
  },
  'en-US': {
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    edit: 'Edit nickname',
    cancel: 'Cancel',
    remove: 'Delete account',
    removeTitle: 'Delete your account?',
    removeBlog: 'stop being an author on the blog first',
    removePlugin:
      'Plugins you listed in the mysecretary plugin market stop working too, and people who installed them can no longer use them.',
    turnOn: 'Turn on',
    next: 'Next',
    saved: 'I have saved them',
    enabled: 'Two-step verification On',
    review: 'Review and confirm',
  },
}

/** 站点方格里被从中间折开的英文单词 */
const brokenWords = (page: Page) =>
  page.evaluate(() => {
    const broken: string[] = []
    for (const tile of document.querySelectorAll('main a[href^="https://"]')) {
      const walker = document.createTreeWalker(tile, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const match of node.textContent!.matchAll(/[A-Za-z]+/g)) {
          const range = document.createRange()
          range.setStart(node, match.index)
          range.setEnd(node, match.index + match[0].length)
          if (range.getClientRects().length > 1) broken.push(match[0])
        }
      }
    }
    return broken
  })

async function expectSound(page: Page, name: string) {
  await expectAccessible(page, name)
  // 下面的断词检查要真的找到两个方格
  await expect(page.locator('main a[href^="https://"]')).toHaveCount(2)
  expect.soft(await overlaps(page), `${name} 重叠`).toEqual([])
  expect.soft(await brokenWords(page), `${name} 断词`).toEqual([])
}

for (const [locale, copy] of Object.entries(COPY)) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`320px ${locale} ${colorScheme}`, () => {
      test.use({ locale, viewport: { width: 320, height: 640 } })

      test(`账号页布局与可访问性：小屏与无障碍（${locale}，${colorScheme}）`, async ({
        page,
        auth,
      }) => {
        auth.seedUser({ ...LONG, passwordUpdatedAt: '2026-12-26T00:00:00.000Z' })
        // 减少动效：axe 不会测到颜色过渡的中间值
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
        await page.goto('/login?next=https%3A%2F%2Fcurryxu.com%2Faccount')
        await page.getByLabel(copy.email).fill(LONG.email)
        await page.getByLabel(copy.password, { exact: true }).fill(LONG.password)
        await page.getByRole('button', { name: copy.signIn }).click()
        await page.waitForURL('https://curryxu.com/account')

        const turnOn = page.getByRole('button', { name: copy.turnOn, exact: true })
        await expect(turnOn).toBeVisible()
        await expectSound(page, '默认')

        await page.getByRole('button', { name: copy.edit }).click()
        await expectSound(page, '编辑昵称')
        await page.getByRole('button', { name: copy.cancel }).click()

        await page.getByRole('button', { name: copy.remove }).click()
        await expect(page.getByRole('heading', { name: copy.removeTitle })).toBeVisible()
        await expectSound(page, '注销确认')
        const panel = page.getByRole('region', { name: copy.removeTitle })
        await expect(panel).toContainText(copy.removeBlog)
        await expect(panel).toContainText(copy.removePlugin)
        const widths = await panel.evaluate((node) => ({
          page: document.documentElement.scrollWidth,
          overflow: node.scrollWidth - node.clientWidth,
        }))
        expect(widths.page).toBeLessThanOrEqual(320)
        expect(widths.overflow).toBeLessThanOrEqual(0)
        await page.getByRole('button', { name: copy.cancel }).click()

        await turnOn.click()
        await page.locator('[name=totp-password]').fill(LONG.password)
        await page.getByRole('button', { name: copy.next }).click()
        await page.locator('[name=totp-code]').fill(TOTP_CODE)
        await turnOn.click()
        const saved = page.getByRole('button', { name: copy.saved })
        await expect(saved).toBeVisible()
        await expectSound(page, '恢复码未保存')
        await saved.click()
        await expect(page.getByRole('heading', { name: copy.enabled })).toBeVisible()
        await expectSound(page, '两步验证已开启')

        auth.setTermsVersion('2026-12-26')
        await page.reload()
        await expect(page.getByRole('link', { name: copy.review })).toBeVisible()
        await expect(page.getByRole('heading', { name: copy.enabled })).toBeVisible()
        await expectSound(page, '需要重新确认协议')
      })
    })
  }
}

test.describe('英文', () => {
  test.use({ locale: 'en-US' })

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`账号页面的外观与可访问性：英文账号页与确认说明（${colorScheme}）`, async ({
      page,
      auth,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.goto('/login?next=https%3A%2F%2Fcurryxu.com%2Faccount')
      await page.getByLabel('Email').fill(ALICE.email)
      await page.getByLabel('Password', { exact: true }).fill(ALICE.password)
      await page.getByRole('button', { name: 'Sign in' }).click()
      await page.waitForURL('https://curryxu.com/account')
      await expect(page).toHaveTitle('Account - curryxu')

      auth.fault('auth/account/delete', { status: 500 })
      await page.getByRole('button', { name: 'Delete account' }).click()
      await page.getByRole('button', { name: 'Delete account' }).click()
      await expect(page.getByRole('alert')).toBeVisible()
      await expectAccessible(page, '英文确认说明')

      await page.getByRole('button', { name: 'Delete account' }).click()
      await expect(page.getByText('Your account has been deleted.')).toBeVisible()
      await expectAccessible(page, '主页上的英文提示')
    })
  }
})
