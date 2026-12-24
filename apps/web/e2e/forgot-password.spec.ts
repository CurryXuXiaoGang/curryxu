/**
 * e2e tests for the /forgot-password page and login-page entry.
 * Proves: 登录页提供忘记密码入口 / 忘记密码页的内容与访问
 *
 * Uses e2e/support/stub.ts which starts a worker-scoped auth stub on port 4101
 * and resets it before each test.
 */
import { test, expect } from './support/stub'
import { loginAs } from './support/session'

const LOGIN_PATH = '/login'
const FORGOT_PATH = '/forgot-password'

// ─── 登录页提供忘记密码入口 / 入口保留来源页 ─────────────────────────────────────

test('登录页提供忘记密码入口 / 入口保留来源页', async ({ page }) => {
  await page.goto(`${LOGIN_PATH}?next=%2Faccount`)
  const link = page.getByRole('link', { name: '忘记密码？' })
  await expect(link).toBeVisible()
  await link.click()
  await expect(page).toHaveURL(`${FORGOT_PATH}?next=%2Faccount`)
})

// ─── 登录页提供忘记密码入口 / 不合法的 next 不被带到重置页 ──────────────────────────

test('登录页提供忘记密码入口 / 不合法的 next 不被带到重置页', async ({ page }) => {
  await page.goto(`${LOGIN_PATH}?next=https%3A%2F%2Fevil.example%2F`)
  const link = page.getByRole('link', { name: '忘记密码？' })
  await expect(link).toBeVisible()
  await expect(link).toHaveAttribute('href', FORGOT_PATH)
})

// ─── 忘记密码页的内容与访问 / 访客看到的重置表单 ────────────────────────────────────

test('忘记密码页的内容与访问 / 访客看到的重置表单', async ({ page }) => {
  await page.goto(FORGOT_PATH)

  // h1
  await expect(page.getByRole('heading', { level: 1, name: '重置密码' })).toBeVisible()

  // Three inputs in order
  const emailInput = page.getByLabel('邮箱', { exact: true })
  const codeInput = page.getByLabel('验证码', { exact: true })
  const newPasswordInput = page.getByLabel('新密码', { exact: true })
  await expect(emailInput).toBeVisible()
  await expect(codeInput).toBeVisible()
  await expect(newPasswordInput).toBeVisible()

  // No checkbox
  await expect(page.getByRole('checkbox')).toHaveCount(0)

  // Buttons present
  await expect(page.getByRole('button', { name: '获取验证码' })).toBeVisible()
  await expect(page.getByRole('button', { name: '重置密码' })).toBeVisible()

  // Show/hide password toggle
  await expect(page.getByRole('button', { name: '显示密码' })).toBeVisible()

  // 返回登录 link
  const backLink = page.getByRole('link', { name: '返回登录' })
  await expect(backLink).toBeVisible()
  await expect(backLink).toHaveAttribute('href', LOGIN_PATH)
})

// ─── 忘记密码页的内容与访问 / 返回登录保留来源页 ────────────────────────────────────

test('忘记密码页的内容与访问 / 返回登录保留来源页', async ({ page }) => {
  await page.goto(`${FORGOT_PATH}?next=%2Faccount`)
  await page.getByRole('link', { name: '返回登录' }).click()
  await expect(page).toHaveURL(`${LOGIN_PATH}?next=%2Faccount`)
})

// ─── 忘记密码页的内容与访问 / 已登录用户访问重置页 ───────────────────────────────────

test('忘记密码页的内容与访问 / 已登录用户访问重置页', async ({ page, stub }) => {
  await loginAs(page, stub)
  await page.goto(`${FORGOT_PATH}?next=%2Faccount`)
  await expect(page).toHaveURL('/account')
  await expect(page.getByRole('button', { name: '重置密码' })).toHaveCount(0)
})

test('忘记密码页的内容与访问 / 已登录用户访问重置页且没有 next', async ({ page, stub }) => {
  await loginAs(page, stub)
  await page.goto(FORGOT_PATH)
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('button', { name: '重置密码' })).toHaveCount(0)
})
