import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'

const ALICE = { email: 'alice@example.com', password: 'abc12345', nickname: '小艾' }
const BLOG = 'https://blog.curryxu.com/'
const FORGOT = `/forgot-password?next=${encodeURIComponent(BLOG)}`
const SENT = '如果该邮箱已注册，验证码已发送，请查收邮件（可能在垃圾邮件里）'

const codeButton = (page: Page) => page.getByRole('button', { name: '获取验证码' })
const submitButton = (page: Page) => page.getByRole('button', { name: '重置密码' })
const bodies = (auth: { requests: { op: string; body: unknown }[] }, op: string) =>
  auth.requests.filter((request) => request.op === op).map((request) => request.body)

test.use({ locale: 'zh-CN' })

test.beforeEach(({ auth }) => {
  auth.seedUser(ALICE)
})

test('用验证码重置密码：重置成功', async ({ page, auth }) => {
  await page.goto(FORGOT)
  await page.getByLabel('邮箱').fill(ALICE.email)
  await codeButton(page).click()
  await expect(page.getByText(SENT)).toBeVisible()
  await expect(page.getByRole('button', { name: /^\d+ 秒后重发$/ })).toBeVisible()

  await page
    .getByLabel('验证码', { exact: true })
    .fill(`　${auth.codeFor(ALICE.email, 'reset_password')} `)
  await page.getByLabel('新密码', { exact: true }).fill('newpass123')
  await submitButton(page).click()
  await page.waitForURL(`https://curryxu.com/login?reset=1&next=${encodeURIComponent(BLOG)}`)
  await expect(page.getByText('密码已重置，请用新密码登录')).toBeVisible()
  await expect(page.getByLabel('密码', { exact: true })).toBeVisible()
})

test('已登录时不再要求输密码：已登录时打开找回密码页', async ({ page, auth }) => {
  await page.goto('/login')
  await page.getByLabel('邮箱').fill(ALICE.email)
  await page.getByLabel('密码', { exact: true }).fill(ALICE.password)
  await page.getByRole('button', { name: '登录' }).click()
  await page.waitForURL('https://curryxu.com/')
  await page.waitForLoadState('networkidle')
  const before = auth.requests.length

  await page.goto('/forgot-password', { waitUntil: 'networkidle' })
  await expect(submitButton(page)).toBeVisible()
  await expect(page).toHaveURL('https://curryxu.com/forgot-password')
  // 只有页眉查一次登录状态，找回密码页自己不查
  expect(auth.requests.slice(before).map(({ op }) => op)).toEqual(['auth/session'])
})

test('用验证码重置密码：验证码错误时提示在按钮正上方', async ({ page, auth }) => {
  await page.setViewportSize({ width: 375, height: 480 })
  await page.goto(FORGOT)
  await page.getByLabel('邮箱').fill(ALICE.email)
  await page.getByLabel('验证码', { exact: true }).fill('000000')
  await page.getByLabel('新密码', { exact: true }).fill('newpass123')
  await submitButton(page).click()

  const alert = page.getByRole('alert')
  await expect(alert).toHaveText(/验证码错误或已过期/)
  await expect(alert).toBeInViewport({ ratio: 1 })
  await expect(submitButton(page)).toBeInViewport({ ratio: 1 })
  const [a, b] = [(await alert.boundingBox())!, (await submitButton(page).boundingBox())!]
  expect(b.y - (a.y + a.height)).toBeGreaterThanOrEqual(0)
  expect(b.y - (a.y + a.height)).toBeLessThanOrEqual(40)
  await expect(page.getByLabel('邮箱')).toHaveValue(ALICE.email)
  await expect(page.getByLabel('验证码', { exact: true })).toHaveValue('000000')
  await expect(page.getByLabel('新密码', { exact: true })).toHaveValue('newpass123')
  expect(bodies(auth, 'auth/password/reset')).toHaveLength(1)
})

for (const locale of ['zh-CN', 'en-US']) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`${locale} ${colorScheme}`, () => {
      test.use({ locale, colorScheme, viewport: { width: 320, height: 640 } })

      test('账号页面的外观与可访问性：找回密码页及错误状态', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        const check = async () => {
          const { violations } = await new AxeBuilder({ page }).analyze()
          expect(
            violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
          ).toEqual([])
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
            ),
          ).toBe(true)
        }
        await page.goto(FORGOT)
        const submit = page.getByRole('button', { name: /^(重置密码|Reset password)$/ })
        await submit.click()
        await expect(page.getByLabel(/^(邮箱|Email)$/)).toHaveAttribute('aria-invalid', 'true')
        await check()

        await page.getByLabel(/^(邮箱|Email)$/).fill(ALICE.email)
        await page.getByRole('button', { name: /获取验证码|Send code/ }).click()
        await expect(page.getByRole('status')).toBeVisible()
        await check()

        await page.getByLabel(/^(验证码|Verification code)$/).fill('000000')
        await page.getByLabel(/^(新密码|New password)$/).fill('newpass123')
        await submit.click()
        await expect(page.getByRole('alert')).toBeVisible()
        await check()
      })
    })
  }
}
