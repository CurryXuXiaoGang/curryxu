import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

export const ALICE = { email: 'alice@example.com', password: 'abc12345', nickname: '小艾' }

/** 在 /login 用中文界面登录，停在主页 */
export async function signIn(page: Page, { email, password } = ALICE) {
  await page.goto('/login')
  await page.getByLabel('邮箱').fill(email)
  await page.getByLabel('密码', { exact: true }).fill(password)
  await page.getByRole('button', { name: '登录' }).click()
  await page.waitForURL('https://curryxu.com/')
}

/** axe 没有 serious / critical，页面没有横向滚动条 */
export async function expectAccessible(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect
    .soft(
      violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
      name,
    )
    .toEqual([])
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect.soft(overflow, `${name} 横向溢出`).toBeLessThanOrEqual(0)
}
