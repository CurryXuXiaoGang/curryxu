import { expect, test } from './support/fixtures.ts'
import { ALICE, expectAccessible, signIn } from './support/pages.ts'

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
    auth.fault('auth/session', { status: 500 })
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
