import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'

const ALICE = { email: 'alice@example.com', password: 'abc12345', nickname: '小艾' }
const SECRETARY = 'https://mysecretary.curryxu.com/'
const loginUrl = (next: string) => `/login?next=${encodeURIComponent(next)}`

async function submit(page: Page, { email, password } = ALICE) {
  await page.getByLabel('邮箱').fill(email)
  await page.getByLabel('密码', { exact: true }).fill(password)
  await page.getByRole('button', { name: '登录' }).click()
}

const sent = (auth: { requests: { op: string }[] }, op: string) =>
  auth.requests.filter((request) => request.op === op).length

test.beforeEach(({ auth }) => {
  auth.seedUser(ALICE)
})

test.describe('中文', () => {
  test.use({ locale: 'zh-CN' })

  test('邮箱密码登录：登录成功', async ({ page, context }) => {
    await page.goto('/login')
    await submit(page, { ...ALICE, email: ' alice@example.com ' })
    await page.waitForURL('https://curryxu.com/')
    const names = (await context.cookies()).map(({ name }) => name).sort()
    expect(names).toEqual(['cx_access', 'cx_refresh'])

    await page.goto('/account')
    await expect(page.getByText(ALICE.nickname)).toBeVisible()
  })

  test('登录后的去向：回到我的秘书', async ({ page }) => {
    await page.goto(loginUrl('https://mysecretary.curryxu.com/tasks?id=7'))
    await expect(page.getByText('需要登录后才能访问该页面')).toBeVisible()
    await submit(page)
    await page.waitForURL('https://mysecretary.curryxu.com/tasks?id=7')
  })

  test('登录后的去向：不合法的 next 被忽略', async ({ page, context }) => {
    for (const next of [
      'https://evil.example/',
      'https://curryxu.com.evil.example/',
      'http://blog.curryxu.com/',
      'https://blog.curryxu.com:8443/',
      'https://a@blog.curryxu.com/',
      '//evil.example',
      '/account',
      'https://curryxu.com/login',
    ]) {
      await context.clearCookies()
      await page.goto(loginUrl(next))
      await expect(page.getByRole('link', { name: '去注册' })).toHaveAttribute('href', '/register')
      await submit(page)
      await page.waitForURL('https://curryxu.com/')
    }
  })

  test('已登录时不再要求输密码：直接回到来路', async ({ page, context, auth }) => {
    await page.goto('/login')
    await submit(page)
    await page.waitForURL('https://curryxu.com/')
    await context.clearCookies({ name: 'cx_access' })

    // 密码框出现过一瞬间也算
    let passwordSeen = false
    await page.exposeFunction('reportPassword', () => {
      passwordSeen = true
    })
    await page.addInitScript(() => {
      new MutationObserver(() => {
        if (document.querySelector('input[name=password]')) {
          ;(window as unknown as { reportPassword(): void }).reportPassword()
        }
      }).observe(document, { childList: true, subtree: true })
    })
    await page.goto(loginUrl(SECRETARY))
    await page.waitForURL(SECRETARY)

    expect(sent(auth, 'auth/refresh')).toBe(1)
    expect(passwordSeen).toBe(false)
    expect((await context.cookies()).map(({ name }) => name)).toContain('cx_access')
  })

  test('已登录时不再要求输密码：状态查询失败显示表单', async ({ page, auth }) => {
    // 页眉和登录页各查一次
    auth.fault('auth/session', { status: 500 }, 2)
    await page.goto(loginUrl(SECRETARY))
    await expect(page.getByLabel('密码', { exact: true })).toBeVisible()
    expect(page.url()).toContain('https://curryxu.com/login')
    expect(sent(auth, 'auth/refresh')).toBe(0)
  })

  test('登录不来回跳：对方反复跳回登录页', async ({ page, auth }) => {
    await page.goto('/login')
    await submit(page)
    await page.waitForURL('https://curryxu.com/')

    let visits = 0
    await page.route(`${SECRETARY}**`, (route) => {
      visits++
      return route.fulfill({
        contentType: 'text/html',
        body: `<script>location.replace('https://curryxu.com${loginUrl(SECRETARY)}')</script>`,
      })
    })
    await page.goto(loginUrl(SECRETARY)).catch(() => {
      // 页面马上又跳走，goto 可能报「导航被打断」
    })

    await expect(page.getByRole('heading', { name: '已登录' })).toBeVisible()
    await expect(page.getByRole('link', { name: '继续前往' })).toHaveAttribute('href', SECRETARY)
    expect(visits).toBe(1)
    expect(sent(auth, 'auth/refresh')).toBe(2)
  })

  test('登录不来回跳：续期被拒绝', async ({ page, auth }) => {
    await page.goto('/login')
    await submit(page)
    await page.waitForURL('https://curryxu.com/')
    // 主页页眉的查询先发完，不占下面的名额
    await page.waitForLoadState('networkidle')
    await page.route('**/api/auth/session', async (route) => {
      await route.fulfill({ json: { status: 'anonymous' } })
    })
    await page.route(
      '**/api/auth/session',
      (route) =>
        route.fulfill({
          json: { status: 'active', user: { id: '10001', email: ALICE.email, nickname: null } },
        }),
      { times: 2 },
    )
    auth.fault('auth/refresh', { status: 401 })

    await page.goto(loginUrl('https://blog.curryxu.com/'))
    await expect(page.getByLabel('密码', { exact: true })).toBeVisible()
    expect(page.url()).toContain('https://curryxu.com/login')
    expect(sent(auth, 'auth/refresh')).toBe(1)
  })

  test('失败提示在操作处可见：小屏上密码错误', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 480 })
    await page.goto(loginUrl(SECRETARY))
    await submit(page, { ...ALICE, password: 'wrong-one' })

    const alert = page.getByRole('alert')
    const button = page.getByRole('button', { name: '登录' })
    await expect(alert).toHaveText(/邮箱或密码错误/)
    // 等滚动停止：完整可见后位置不再变
    await expect(alert).toBeInViewport({ ratio: 1 })
    await expect(button).toBeInViewport({ ratio: 1 })
    const [a, b] = [(await alert.boundingBox())!, (await button.boundingBox())!]
    expect(b.y - (a.y + a.height)).toBeGreaterThanOrEqual(0)
    expect(b.y - (a.y + a.height)).toBeLessThanOrEqual(40)
    await expect(page.getByLabel('邮箱')).toHaveValue(ALICE.email)
    await expect(page.getByLabel('密码', { exact: true })).toHaveValue('wrong-one')
  })

  test('失败提示在操作处可见：服务超时', async ({ page, auth }) => {
    test.setTimeout(30_000)
    await page.goto('/login')
    auth.fault('auth/login', { status: 200, delayMs: 20_000 })
    const start = Date.now()
    await submit(page)
    await expect(page.getByRole('alert')).toHaveText(/服务暂时不可用，请稍后重试/, {
      timeout: 18_000,
    })
    const elapsed = Date.now() - start
    expect(elapsed).toBeGreaterThanOrEqual(15_000)
    expect(elapsed).toBeLessThanOrEqual(17_000)

    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL('https://curryxu.com/')
    expect(sent(auth, 'auth/login')).toBe(2)
  })

  test('失败提示在操作处可见：按网络地址限流', async ({ page, auth }) => {
    await page.goto('/login')
    auth.fault('auth/login', { status: 429, message: '请求太频繁，请稍后再试' })
    await submit(page)
    await expect(page.getByRole('alert')).toHaveText(/请求太频繁，请稍后再试/)
    await expect(page.getByLabel('邮箱')).toHaveValue(ALICE.email)
    await expect(page.getByLabel('密码', { exact: true })).toHaveValue(ALICE.password)
  })

  for (const scheme of ['light', 'dark'] as const) {
    test(`账号页面的外观与可访问性：登录页及错误状态（${scheme}）`, async ({ page }) => {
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
      await page.goto(loginUrl(SECRETARY))
      await page.getByRole('button', { name: '登录' }).click()
      await expect(page.getByText('请输入正确的邮箱地址')).toBeVisible()
      await check()
      await submit(page, { ...ALICE, password: 'wrong-one' })
      await expect(page.getByRole('alert')).toBeVisible()
      await check()
      await page.goto('/login?reset=1')
      await expect(page.getByText('密码已重置，请用新密码登录')).toBeVisible()
      await check()
    })
  }
})

test.describe('英文', () => {
  test.use({ locale: 'en-US' })

  test('页面语言跟随访客选择：英文浏览器', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await page.getByLabel('Email').fill(ALICE.email)
    await page.getByLabel('Password', { exact: true }).fill('wrong-one')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toHaveText(/Incorrect email or password/)
  })
})

test.describe('其他中文变体', () => {
  test.use({ locale: 'zh-TW' })

  test('页面语言跟随访客选择：其他中文变体', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('登录')
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  })
})
