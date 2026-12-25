import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'

const ALICE = { email: 'alice@example.com', password: 'abc12345', nickname: '小艾' }
const SECRETARY = 'https://mysecretary.curryxu.com/'
const LOGIN = `/login?next=${encodeURIComponent(SECRETARY)}`

const agreeButton = (page: Page) => page.getByRole('button', { name: '同意并继续' })
const versions = (auth: { requests: { op: string; body: unknown }[] }) =>
  auth.requests.filter((r) => r.op === 'auth/terms/agree').map((r) => r.body)

/** 用同意过旧版本的账号登录，停在确认页，版本也取回来了 */
async function signInToConfirm(page: Page) {
  await page.goto(LOGIN)
  const version = page.waitForResponse('**/api/legal/version')
  await page.getByLabel('邮箱').fill(ALICE.email)
  await page.getByLabel('密码', { exact: true }).fill(ALICE.password)
  await page.getByRole('button', { name: '登录' }).click()
  await (await version).finished()
  await expect(agreeButton(page)).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
}

test.use({ locale: 'zh-CN' })

test.beforeEach(({ auth }) => {
  auth.seedUser({ ...ALICE, termsVersion: '2026-01-01' })
})

test('重新确认新版协议：同意后回到来路', async ({ page, context, auth }) => {
  await signInToConfirm(page)
  expect((await context.cookies()).map(({ name }) => name)).toEqual(['cx_refresh'])
  expect(page.url()).toContain('https://curryxu.com/login')

  // 带着会话重新打开登录页，同样停在确认页
  await page.goto(LOGIN)
  await expect(page.getByRole('heading', { name: '用户协议已更新' })).toBeVisible()
  const popup = page.waitForEvent('popup')
  await page.getByRole('link', { name: '用户协议', exact: true }).click()
  await expect(await popup).toHaveURL('https://curryxu.com/legal/terms')

  await agreeButton(page).click()
  await page.waitForURL(SECRETARY)
  expect(versions(auth)).toEqual([{ version: '2026-12-25' }])
  expect(auth.requests.filter((r) => r.op === 'auth/refresh')).toHaveLength(1)
  expect((await context.cookies()).map(({ name }) => name)).toContain('cx_access')
})

test('重新确认新版协议：确认期间版本又更新', async ({ page, auth }) => {
  await signInToConfirm(page)
  auth.setTermsVersion('2026-12-26')
  await agreeButton(page).click()
  await expect(page.getByText('协议已更新，请阅读后再确认')).toBeVisible()
  expect(page.url()).toContain('https://curryxu.com/login')

  await agreeButton(page).click()
  await page.waitForURL(SECRETARY)
  expect(versions(auth)).toEqual([{ version: '2026-12-25' }, { version: '2026-12-26' }])
})

test('重新确认新版协议：退出登录回到表单', async ({ page, context }) => {
  await signInToConfirm(page)
  await page.getByRole('button', { name: '退出登录' }).click()
  await expect(page.getByLabel('密码', { exact: true })).toBeVisible()
  expect(await context.cookies()).toEqual([])
  await expect(page.getByRole('heading', { level: 1, name: '登录' })).toBeFocused()
})

for (const scheme of ['light', 'dark'] as const) {
  test(`账号页面的外观与可访问性：确认页及错误状态（${scheme}）`, async ({ page, auth }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    const check = async () => {
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
        [],
      )
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      ).toBe(true)
    }
    await signInToConfirm(page)
    await check()
    auth.fault('auth/logout', { status: 500 })
    await page.getByRole('button', { name: '退出登录' }).click()
    await expect(page.getByRole('alert')).toHaveText(/退出失败，请稍后重试/)
    await check()
    auth.setTermsVersion('2026-12-26')
    await agreeButton(page).click()
    await expect(page.getByText('协议已更新，请阅读后再确认')).toBeVisible()
    await check()
  })
}
