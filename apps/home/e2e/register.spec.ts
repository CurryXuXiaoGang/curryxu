import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'

const EMAIL = 'alice@example.com'
const SECRETARY = 'https://mysecretary.curryxu.com/'
const REGISTER = `/register?next=${encodeURIComponent(SECRETARY)}`
const HINT = '请先勾选同意《用户协议》和《隐私政策》'

const codeButton = (page: Page) => page.getByRole('button', { name: '获取验证码' })
const submitButton = (page: Page) => page.getByRole('button', { name: '注册并登录' })
const bodies = (auth: { requests: { op: string; body: unknown }[] }, op: string) =>
  auth.requests.filter((request) => request.op === op).map((request) => request.body)

/** 打开注册页，等表单出现、版本也取回来了 */
async function openRegister(page: Page) {
  const version = page.waitForResponse('**/api/legal/version')
  await page.goto(REGISTER)
  await (await version).finished()
  await expect(submitButton(page)).toBeVisible()
}

test.use({ locale: 'zh-CN' })

test('邮箱验证码注册：注册成功', async ({ page, context, auth }) => {
  await openRegister(page)
  await page.getByRole('checkbox').check()
  await page.getByLabel('邮箱').fill(EMAIL)
  await codeButton(page).click()
  await expect(page.getByText('验证码已发送，请查收邮件（可能在垃圾邮件里）')).toBeVisible()
  await expect(page.getByRole('button', { name: /^\d+ 秒后重发$/ })).toBeVisible()

  await page.getByLabel('验证码', { exact: true }).fill(`　${auth.codeFor(EMAIL, 'register')} `)
  await page.getByLabel('昵称').fill(' 小艾 ')
  await page.getByLabel('密码', { exact: true }).fill('abc12345')
  await submitButton(page).click()
  await page.waitForURL(SECRETARY)

  expect(bodies(auth, 'auth/register')).toEqual([
    expect.objectContaining({ nickname: '小艾', termsVersion: '2026-12-25' }),
  ])
  const names = (await context.cookies()).map(({ name }) => name).sort()
  expect(names).toEqual(['cx_access', 'cx_refresh'])
})

test('邮箱验证码注册：协议版本已过期', async ({ page, auth }) => {
  await openRegister(page)
  await page.getByRole('checkbox').check()
  await page.getByLabel('邮箱').fill(EMAIL)
  await codeButton(page).click()
  await expect(page.getByText('验证码已发送')).toBeVisible()
  await page.getByLabel('验证码', { exact: true }).fill(auth.codeFor(EMAIL, 'register'))
  await page.getByLabel('昵称').fill('小艾')
  await page.getByLabel('密码', { exact: true }).fill('abc12345')
  auth.setTermsVersion('2026-12-26')
  await submitButton(page).click()

  await expect(page.getByText('协议已更新，请阅读后再确认')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.getByLabel('昵称')).toHaveValue('小艾')

  await page.getByRole('checkbox').check()
  await submitButton(page).click()
  await page.waitForURL(SECRETARY)
})

test('发送邮箱验证码：注册页邮箱已注册', async ({ page, auth }) => {
  auth.seedUser({ email: EMAIL, password: 'abc12345' })
  await openRegister(page)
  await page.getByRole('checkbox').check()
  await page.getByLabel('邮箱').fill(EMAIL)
  await codeButton(page).click()
  await expect(page.getByText('该邮箱已注册')).toBeVisible()
  await expect(codeButton(page)).toBeVisible()
  await page.getByRole('link', { name: '去登录' }).first().click()
  await page.waitForURL(`https://curryxu.com/login?next=${encodeURIComponent(SECRETARY)}`)
})

test('注册须同意协议：未勾选时获取验证码', async ({ page, auth }) => {
  await page.setViewportSize({ width: 375, height: 480 })
  await openRegister(page)
  await codeButton(page).click()

  const alert = page.getByRole('alert')
  const checkbox = page.getByRole('checkbox')
  await expect(alert).toHaveText(new RegExp(HINT))
  // 等滚动停止：完整可见后位置不再变
  await expect(checkbox).toBeInViewport({ ratio: 1 })
  await expect(alert).toBeInViewport({ ratio: 1 })
  await expect(checkbox).toBeFocused()
  const [a, b] = [(await alert.boundingBox())!, (await codeButton(page).boundingBox())!]
  expect(a.y - (b.y + b.height)).toBeGreaterThanOrEqual(0)
  expect(a.y - (b.y + b.height)).toBeLessThanOrEqual(40)
  expect(bodies(auth, 'auth/email/send-code')).toEqual([])
})

test('注册须同意协议：未勾选时提交', async ({ page, auth }) => {
  await page.setViewportSize({ width: 375, height: 480 })
  await openRegister(page)
  await submitButton(page).click()
  await expect(page.getByRole('alert')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('checkbox')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('checkbox')).toBeFocused()
  expect(bodies(auth, 'auth/register')).toEqual([])
})

test('注册须同意协议：打开协议不丢输入', async ({ page }) => {
  await openRegister(page)
  await page.getByLabel('邮箱').fill(EMAIL)
  await page.getByLabel('昵称').fill('小艾')
  const popup = page.waitForEvent('popup')
  await page.getByRole('link', { name: '《用户协议》' }).click()
  await expect(await popup).toHaveURL('https://curryxu.com/legal/terms')
  await expect(page.getByLabel('邮箱')).toHaveValue(EMAIL)
  await expect(page.getByLabel('昵称')).toHaveValue('小艾')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
})

for (const locale of ['zh-CN', 'en-US']) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`${locale} ${colorScheme}`, () => {
      test.use({ locale, colorScheme, viewport: { width: 320, height: 640 } })

      test('账号页面的外观与可访问性：注册页及错误状态', async ({ page, auth }) => {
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
        await page.goto(REGISTER)
        const code = page.getByRole('button', { name: /获取验证码|Send code/ })
        await code.click()
        await expect(page.getByRole('alert')).toBeVisible()
        await check()

        await page.getByRole('checkbox').check()
        auth.seedUser({ email: EMAIL, password: 'abc12345' })
        await page.getByLabel(/^(邮箱|Email)$/).fill(EMAIL)
        await code.click()
        await expect(page.getByRole('link', { name: /^(去登录|Sign in)$/ })).toHaveCount(2)
        await check()

        await page.getByLabel(/^(邮箱|Email)$/).fill('bob@example.com')
        await code.click()
        await expect(page.getByRole('status')).toBeVisible()
        await check()
      })
    })
  }
}
