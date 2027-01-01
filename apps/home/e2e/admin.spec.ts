import type { Page } from '@playwright/test'
import { TOTP_CODE } from './support/fake-auth/state.ts'
import { expect, test } from './support/fixtures.ts'
import { ALICE, expectAccessible, signIn, tabTo } from './support/pages.ts'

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
  await expect(page.getByRole('list', { name: '等我处理' })).toContainText('喝水打卡')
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

  await expect(heading(page, /要我做的/)).toBeVisible()
})

test('主页与账号页没有指向后台的链接', async ({ page, auth }) => {
  auth.seedUser(OWNER)
  await signInWithCode(page)
  for (const path of ['/', '/account']) {
    await page.goto(path, { waitUntil: 'networkidle' })
    await expect(page.locator('a[href*="/admin"]')).toHaveCount(0)
  }
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`后台在手机和键盘上可用：320px（${colorScheme}）`, async ({ page, auth }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    auth.seedUser(OWNER)
    auth.setTodo(TODO)
    await signInWithCode(page)
    await page.goto('/admin')

    await expect(heading(page, '要我做的 4')).toBeVisible()
    await expect(page.getByText(LONG)).toBeVisible()
    await expectAccessible(page, `320px ${colorScheme}`)
    await tabTo(page, '刷新')
    for (const name of ['去审核', '去审核', '去审核', '去看看', '打开']) await tabTo(page, name)
  })
}

test('只用键盘打开一条的处理链接', async ({ page, auth }) => {
  auth.seedUser(OWNER)
  auth.setTodo(TODO)
  await signInWithCode(page)
  await page.goto('/admin')
  await expect(heading(page, /要我做的/)).toBeVisible()
  // 博客不在本次测试里：只看去了哪个地址
  await page.route('https://blog.curryxu.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>blog</title>' }),
  )

  await tabTo(page, '去审核')
  await page.keyboard.press('Enter')

  await expect(page).toHaveURL('https://blog.curryxu.com/write/admin/review?id=sub-1')
})
