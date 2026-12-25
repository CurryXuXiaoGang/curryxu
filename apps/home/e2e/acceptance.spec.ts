import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { ALICE, expectAccessible, signIn } from './support/pages.ts'

const WIDE_TABLE = [
  '<h2>我们收集的信息</h2><table><thead><tr>',
  '<th>信息</th><th>用途</th><th>保存期限</th><th>是否必需</th><th>提供给谁</th>',
  '</tr></thead><tbody><tr>',
  '<td>邮箱地址</td><td>登录与找回密码</td><td>注销时清除</td><td>必需</td><td>不提供</td>',
  '</tr></tbody></table>',
].join('')

test.use({ locale: 'zh-CN' })

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`两种外观与小屏（${colorScheme}）`, () => {
    test.use({ viewport: { width: 320, height: 640 } })
    test.beforeEach(async ({ page, auth }) => {
      // 减少动效：axe 不会测到颜色过渡的中间值
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      auth.seedUser(ALICE)
    })

    test('账号页面的外观与可访问性 / 两种外观与小屏：登录、注册、找回密码', async ({ page }) => {
      await page.goto('/login')
      const signInButton = page.getByRole('button', { name: '登录' })
      await expect(signInButton).toBeVisible()
      await expectAccessible(page, '登录页')
      await page.getByLabel('邮箱').fill(ALICE.email)
      await page.getByLabel('密码', { exact: true }).fill('wrong-one')
      await signInButton.click()
      await expect(page.getByRole('alert')).toBeVisible()
      await expectAccessible(page, '登录页的错误状态')

      await page.goto('/register')
      const registerButton = page.getByRole('button', { name: '注册并登录' })
      await expect(registerButton).toBeVisible()
      await expectAccessible(page, '注册页')
      await registerButton.click()
      await expect(page.getByRole('alert')).toBeVisible()
      await expectAccessible(page, '注册页的错误状态')

      await page.goto('/forgot-password')
      const resetButton = page.getByRole('button', { name: '重置密码' })
      await expect(resetButton).toBeVisible()
      await expectAccessible(page, '找回密码页')
      await resetButton.click()
      await expect(page.getByLabel('邮箱')).toHaveAttribute('aria-invalid', 'true')
      await expectAccessible(page, '找回密码页的错误状态')
    })

    test('账号页面的外观与可访问性 / 两种外观与小屏：账号页与确认说明', async ({ page, auth }) => {
      await signIn(page)
      auth.fault('auth/session', { status: 500 })
      await page.goto('/account')
      await expect(page.getByRole('alert')).toBeVisible()
      await expectAccessible(page, '账号页查询失败')

      await page.getByRole('button', { name: '重试' }).click()
      await expect(page.getByText(ALICE.nickname)).toBeVisible()
      await expectAccessible(page, '账号页')

      auth.fault('auth/logout', { status: 500 })
      await page.getByRole('button', { name: '退出登录' }).click()
      await expect(page.getByRole('alert')).toBeVisible()
      await expectAccessible(page, '退出失败')

      await page.getByRole('button', { name: '注销账号' }).click()
      await expect(page.getByRole('heading', { name: '确认注销账号' })).toBeVisible()
      await expectAccessible(page, '确认说明')

      auth.fault('auth/account/delete', { status: 500 })
      await page.getByRole('button', { name: '确认注销' }).click()
      await expect(page.getByText('注销失败，请稍后重试')).toBeVisible()
      await expectAccessible(page, '注销失败')
    })

    test('账号页面的外观与可访问性 / 两种外观与小屏：协议页的宽表格', async ({ page, auth }) => {
      for (const kind of ['terms', 'privacy'] as const) {
        auth.setLegalHtml(kind, WIDE_TABLE)
        await page.goto(`/legal/${kind}`)
        await expect(page.getByRole('table')).toBeVisible()
        await expectAccessible(page, kind)
        const scroller = page.locator('[data-table-scroll]')
        expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)

        auth.fault(`legal/${kind}`, { status: 500 })
        await page.reload()
        await expect(page.getByRole('alert')).toBeVisible()
        await expectAccessible(page, `${kind} 加载失败`)
      }
    })
  })
}

/** 按 Tab 直到聚焦到这个控件；经过的每个控件都要有焦点环 */
async function tabTo(page: Page, name: string) {
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    const focused = page.locator(':focus')
    await expect(focused).toHaveCSS('outline-style', 'solid')
    await expect(focused).toHaveCSS('outline-width', '2px')
    const label = await focused.evaluate((el) =>
      el instanceof HTMLInputElement ? el.labels?.[0]?.textContent : el.textContent,
    )
    if (label?.trim() === name) return
  }
  throw new Error(`按 Tab 到不了「${name}」`)
}

test('账号页面的外观与可访问性：只用键盘登录和注销', async ({ page, auth }) => {
  auth.seedUser(ALICE)
  await page.goto('/login?next=https%3A%2F%2Fcurryxu.com%2Faccount')
  await expect(page.getByLabel('邮箱')).toBeVisible()
  await tabTo(page, '邮箱')
  await page.keyboard.type(ALICE.email)
  await tabTo(page, '密码')
  await page.keyboard.type(ALICE.password)
  await tabTo(page, '登录')
  await page.keyboard.press('Enter')
  await page.waitForURL('https://curryxu.com/account')

  await expect(page.getByText(ALICE.nickname)).toBeVisible()
  await tabTo(page, '注销账号')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: '确认注销账号' })).toBeFocused()
  await tabTo(page, '确认注销')
  await page.keyboard.press('Enter')
  await page.waitForURL('https://curryxu.com/?notice=account-deleted')
  await expect(page.getByText('账号已注销。')).toBeVisible()
})

test('凭据不外泄：完整流程的地址与控制台', async ({ page, context, auth }) => {
  const seen: string[] = []
  page.on('request', (request) => seen.push(request.url()))
  page.on('framenavigated', (frame) => seen.push(frame.url()))
  page.on('console', (message) => seen.push(message.text()))
  page.on('pageerror', (error) => seen.push(`${error.message}\n${error.stack}`))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.log(`securitypolicyviolation ${event.violatedDirective} ${event.blockedURI}`)
    })
  })
  const secrets = ['abc12345', 'newpass123']
  const collectTokens = async () => {
    const cookies = await context.cookies()
    expect(cookies.map(({ name }) => name).sort()).toEqual(['cx_access', 'cx_refresh'])
    secrets.push(...cookies.map(({ value }) => value))
  }

  // 注册
  const version = page.waitForResponse('**/api/legal/version')
  await page.goto('/register')
  await (await version).finished()
  await page.getByRole('checkbox').check()
  await page.getByLabel('邮箱').fill(ALICE.email)
  await page.getByRole('button', { name: '获取验证码' }).click()
  await expect(page.getByText('验证码已发送')).toBeVisible()
  const registerCode = auth.codeFor(ALICE.email, 'register')
  await page.getByLabel('验证码', { exact: true }).fill(registerCode)
  await page.getByLabel('昵称').fill(ALICE.nickname)
  await page.getByLabel('密码', { exact: true }).fill('abc12345')
  await page.getByRole('button', { name: '注册并登录' }).click()
  await page.waitForURL('https://curryxu.com/')
  await collectTokens()

  // 退出
  await page.goto('/account')
  await page.getByRole('button', { name: '退出登录' }).click()
  await page.waitForURL('https://curryxu.com/')

  // 重置密码
  await page.goto('/forgot-password')
  await page.getByLabel('邮箱').fill(ALICE.email)
  await page.getByRole('button', { name: '获取验证码' }).click()
  await expect(page.getByText('验证码已发送')).toBeVisible()
  const resetCode = auth.codeFor(ALICE.email, 'reset_password')
  await page.getByLabel('验证码', { exact: true }).fill(resetCode)
  await page.getByLabel('新密码', { exact: true }).fill('newpass123')
  await page.getByRole('button', { name: '重置密码' }).click()
  await page.waitForURL('https://curryxu.com/login?reset=1')

  // 登录
  await page.getByLabel('邮箱').fill(ALICE.email)
  await page.getByLabel('密码', { exact: true }).fill('newpass123')
  await page.getByRole('button', { name: '登录' }).click()
  await page.waitForURL('https://curryxu.com/')
  await collectTokens()

  secrets.push(registerCode, resetCode)
  const output = seen.join('\n')
  expect(output).toContain('https://curryxu.com/api/auth/password/reset')
  for (const secret of secrets) expect(output).not.toContain(secret)
  expect(output).not.toMatch(/content security policy|securitypolicyviolation/i)
})

test('凭据不外泄：登录后的浏览器存储', async ({ page, context, auth }) => {
  auth.seedUser(ALICE)
  await signIn(page)
  // 已登录时再打开登录页会自动跳走，并在会话存储里记下去向
  await page.goto('/login')
  await page.waitForURL('https://curryxu.com/')

  const stored = await page.evaluate(() => ({
    cookie: document.cookie,
    local: JSON.stringify({ ...localStorage }),
    session: JSON.stringify({ ...sessionStorage }),
  }))
  expect(stored.cookie).toBe('')
  expect(stored.session).not.toBe('{}')
  const tokens = (await context.cookies()).map(({ value }) => value)
  expect(tokens).toHaveLength(2)
  for (const secret of [ALICE.password, ...tokens]) {
    expect(stored.local + stored.session).not.toContain(secret)
  }
})
