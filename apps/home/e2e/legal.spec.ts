import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'

const MALICIOUS = [
  '<h1>第一条</h1>',
  '<script>window.pwned = "script"</script>',
  '<img src="x" onerror="window.pwned = \'onerror\'">',
  '<a href="javascript:window.pwned = \'href\'">坏链接</a>',
  '<p>这段文字照常显示</p>',
].join('')

const LONG = [
  '<h1>隐私政策</h1><h2>我们收集的信息</h2>',
  '<p>为了提供账号服务，我们只收集必要的信息。详情见 <a href="https://example.com/a-very-long-path-without-any-break-opportunity-0123456789012345678901234567890123456789">完整说明</a>，或写信到 <a href="mailto:privacy@example.com">privacy@example.com</a>。</p>',
  '<ul><li><strong>邮箱</strong>：用于登录与找回密码。</li><li><strong>昵称</strong>：用于页面展示。</li></ul>',
  '<table><thead><tr><th>信息</th><th>用途</th><th>保存期限</th><th>是否必需</th><th>提供给谁</th></tr></thead>',
  '<tbody><tr><td>邮箱地址</td><td>登录与找回密码</td><td>账号注销时清除</td><td>必需</td><td>不提供给第三方</td></tr>',
  '<tr><td>昵称</td><td>页面展示</td><td>账号注销时清除</td><td>必需</td><td>不提供给第三方</td></tr></tbody></table>',
  '<h3>联系我们</h3><p>有问题请来信。</p>',
].join('')

const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)

async function seriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
}

test.describe('中文', () => {
  test.use({ locale: 'zh-CN' })

  test('协议页面安全展示：正文含恶意内容', async ({ page, auth }) => {
    const messages: string[] = []
    page.on('console', (message) => messages.push(message.text()))
    page.on('pageerror', (error) => messages.push(error.message))
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        console.log(`securitypolicyviolation ${event.violatedDirective}`)
      })
    })
    auth.setLegalHtml('terms', MALICIOUS)

    await page.goto('/legal/terms', { waitUntil: 'networkidle' })

    await expect(page.getByText('这段文字照常显示')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: '第一条' })).toBeVisible()
    await page.getByText('坏链接').click()
    await expect(page.locator('img')).toHaveCount(0)
    await expect(page.locator('main script')).toHaveCount(0)
    await expect(page.locator('a[href^="javascript:" i]')).toHaveCount(0)
    expect(await page.evaluate(() => 'pwned' in window)).toBe(false)
    expect(messages.filter((m) => /content security policy|securitypolicy/i.test(m))).toEqual([])
  })

  test('协议页面安全展示：加载失败后重试', async ({ page, auth }) => {
    auth.fault('legal/privacy', { status: 500 })
    await page.goto('/legal/privacy')
    await expect(page.getByRole('alert')).toHaveText('协议内容暂时无法加载，请稍后重试')

    await page.getByRole('button', { name: '重试' }).click()

    await expect(page.getByText('版本 2026-12-25')).toBeVisible()
    await expect(page.getByText('这是测试用的协议正文。')).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('协议页面安全展示：页面脚本下载失败后重试', async ({ page }) => {
    await page.route('**/assets/legal-*.js', (route) => route.abort())
    await page.goto('/legal/terms')
    await expect(page.getByRole('alert')).toContainText('协议内容暂时无法加载，请稍后重试')
    await expect(page.locator('h1')).toHaveText('用户协议')

    await page.unroute('**/assets/legal-*.js')
    await page.getByRole('button', { name: '重试' }).click()
    await expect(page.getByText('版本 2026-12-25')).toBeVisible()
  })

  for (const scheme of ['light', 'dark'] as const) {
    test(`协议页面安全展示：两种外观与小屏（${scheme}）`, async ({ page, auth }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await page.emulateMedia({ colorScheme: scheme })
      auth.setLegalHtml('privacy', LONG)
      await page.goto('/legal/privacy')
      await expect(page.getByRole('table')).toBeVisible()

      expect(await fits(page)).toBe(true)
      const scroller = page.locator('[data-table-scroll]')
      expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
      expect(await seriousViolations(page)).toEqual([])
      await scroller.focus()
      await page.keyboard.press('ArrowRight')
      await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)

      auth.fault('legal/terms', { status: 500 })
      await page.goto('/legal/terms')
      await expect(page.getByRole('alert')).toBeVisible()
      expect(await fits(page)).toBe(true)
      expect(await seriousViolations(page)).toEqual([])
    })
  }
})

test.describe('英文', () => {
  test.use({ locale: 'en-US' })

  test('页面语言跟随访客选择：英文浏览器看到英文协议页', async ({ page }) => {
    await page.goto('/legal/terms')
    await expect(page.locator('h1')).toHaveText('Terms of Service')
    await expect(page.getByText('Version 2026-12-25')).toBeVisible()
    await expect(page.locator('article [lang="en"] p')).toHaveText(
      'This is placeholder text for tests.',
    )
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await page.keyboard.press('Tab')
    await expect(page.locator(':focus')).toHaveText('Skip to content')
  })
})
