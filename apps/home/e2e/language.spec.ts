import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { ALICE, signIn } from './support/pages.ts'

const HOME_ZH = '你好，我是 Curry'
const HOME_EN = 'Hi, I’m Curry'

test.use({ locale: 'zh-CN' })

const saves = (auth: { requests: { op: string; body: unknown }[] }) =>
  auth.requests.filter((request) => request.op === 'auth/language').map(({ body }) => body)

/** 从下一次打开页面起，记下标题出现过的每一种文字，用来查有没有闪过另一种语言 */
async function recordHeadings(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.assign(window, { seenHeadings: seen })
    new MutationObserver(() => {
      const text = document.querySelector('h1')?.textContent
      if (text && seen.at(-1) !== text) seen.push(text)
    }).observe(document, { subtree: true, childList: true, characterData: true })
  })
  return () => page.evaluate(() => (window as unknown as { seenHeadings: string[] }).seenHeadings)
}

const accountLink = (page: Page, name: '账号' | 'Account') =>
  page.getByRole('banner').getByRole('link', { name, exact: true })

test('登录后的语言跟着账号走 / 换设备', async ({ page, browser, auth }) => {
  auth.seedUser(ALICE)
  await signIn(page)
  // 页眉知道已登录后点的才记到账号
  await expect(accountLink(page, '账号')).toBeVisible()
  const saved = page.waitForResponse('**/api/auth/language')
  await page.getByRole('button', { name: 'English' }).click()
  expect((await saved).status()).toBe(200)

  const other = await browser.newContext()
  const computer = await other.newPage()
  await signIn(computer)
  await computer.goto('/')
  await expect(computer.locator('h1')).toHaveText(HOME_EN)
  await expect(computer.locator('html')).toHaveAttribute('lang', 'en')
  await other.close()
})

test('切换不等待也不报错：保存在离开页面时不丢', async ({ page, auth }) => {
  auth.seedUser(ALICE)
  await signIn(page)
  await expect(accountLink(page, '账号')).toBeVisible()
  // 答复拖住，离开页面时请求还没完
  auth.fault('auth/language', { status: 200, delayMs: 500 })
  await page.getByRole('button', { name: 'English' }).click()
  await page.goto('/download')
  await expect.poll(() => saves(auth)).toEqual([{ language: 'en' }])
  // 下载页这次查询可能赶在保存落地之前，那时页面会换回中文：重新打开直到账号里有。
  // 请求带 keepalive 这一点由 client.test.ts 保证
  await expect(async () => {
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en', { timeout: 1000 })
  }).toPass()
})

const renewals = (auth: { requests: { op: string }[] }) =>
  auth.requests.map(({ op }) => op).filter((op) => op === 'auth/language' || op === 'auth/refresh')

test('保存语言后换新访问令牌 / 保存成功后续期', async ({ page, auth }) => {
  auth.seedUser(ALICE)
  await signIn(page)
  await expect(accountLink(page, '账号')).toBeVisible()
  await page.getByRole('button', { name: 'English' }).click()
  await expect.poll(() => renewals(auth)).toEqual(['auth/language', 'auth/refresh'])
})

test('晚到的续期不盖过退出 / 续期还在路上时退出', async ({ page, context, auth }) => {
  // 扣得久一些，慢机器上退出也赶得及在续期答复之前
  const HOLD_MS = 3000
  const ops = () => auth.requests.map(({ op }) => op)
  const accessCookies = async () =>
    (await context.cookies()).filter(({ name }) => name === 'cx_access')
  auth.seedUser(ALICE)
  await signIn(page)
  await page.goto('/account')
  await expect(page.getByRole('button', { name: '退出登录' })).toBeVisible()
  expect(await accessCookies()).toHaveLength(1)

  // 主页要晚于续期的答复出来：旧页面还活着，晚到的 Set-Cookie 才会生效
  await page.route('https://curryxu.com/', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, HOLD_MS + 2000))
    await route.continue()
  })
  auth.fault('auth/refresh', { status: 200, holdMs: HOLD_MS })
  expect(ops()).not.toContain('auth/refresh')
  await page.getByRole('button', { name: 'English' }).click()
  // 要等假服务处理完续期：退出抢在前面的话续期只会得 401，什么都验不到
  await expect.poll(ops, { intervals: [20] }).toContain('auth/refresh')
  const held = Date.now()
  await page.waitForTimeout(200)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect.poll(ops, { intervals: [20] }).toContain('auth/logout')
  // 答复发出之后才退出的话，不中止续期也能过
  expect(Date.now() - held).toBeLessThan(HOLD_MS - 200)

  await page.waitForURL('https://curryxu.com/')
  await page.waitForTimeout(HOLD_MS)
  expect(await accessCookies()).toEqual([])
})

test('打开页面时账号语言的取得 / 退出后跟系统走', async ({ page, auth }) => {
  auth.seedUser({ ...ALICE, language: 'en' })
  await signIn(page)
  await page.goto('/account')
  const headings = await recordHeadings(page)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.waitForURL('https://curryxu.com/')
  await expect(accountLink(page, '账号')).toHaveCount(0)
  await expect(page.getByRole('banner').getByRole('link', { name: '登录' })).toBeVisible()
  expect(await headings()).toEqual([HOME_ZH])
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
})

test('打开页面时账号语言的取得 / 退出后这次访问点的也忘掉', async ({ page, auth }) => {
  auth.seedUser(ALICE)
  await page.goto('/login')
  await page.getByRole('button', { name: 'English' }).click()
  await page.getByLabel('Email').fill(ALICE.email)
  await page.getByLabel('Password', { exact: true }).fill(ALICE.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL('https://curryxu.com/')
  // 账号没记过语言：登录后仍是登录前点的
  await expect(accountLink(page, 'Account')).toBeVisible()
  await expect(page.locator('h1')).toHaveText(HOME_EN)

  await page.goto('/account')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.waitForURL('https://curryxu.com/')
  await expect(page.locator('h1')).toHaveText(HOME_ZH)
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
})

test('打开页面时账号语言的取得 / 填到一半语言变了', async ({ page, auth }) => {
  auth.seedUser({ ...ALICE, language: 'en' })
  await signIn(page)
  await expect(accountLink(page, 'Account')).toBeVisible()
  await page.evaluate(() => localStorage.setItem('accountLang', 'zh'))

  // 已登录的人在注册页会被带走：让页面自己那次查询失败，表单才留得住，页眉那次照常晚到。
  // 前提是页眉的查询先于页面发出（Shell 里 Header 排在正文前面）
  let queries = 0
  await page.route('**/api/auth/session', (route) =>
    ++queries === 1 ? route.continue() : route.fulfill({ status: 500 }),
  )
  auth.fault('auth/session', { status: 200, delayMs: 2000 })
  await page.goto('/register')
  await page.getByLabel('邮箱').fill('bob@example.com')
  await expect(page.locator('h1')).toHaveText('注册')

  await expect(page.locator('h1')).toHaveText('Sign up')
  await expect(page.getByLabel('Email')).toHaveValue('bob@example.com')
  // 页眉、页面各一次；多出来的话上面按次序分流就不成立了
  expect(queries).toBe(2)
})

test('打开页面时账号语言的取得 / 老用户打开不闪', async ({ page, auth }) => {
  auth.seedUser({ ...ALICE, language: 'en' })
  await signIn(page)
  await expect(accountLink(page, 'Account')).toBeVisible()

  auth.fault('auth/session', { status: 200, delayMs: 2000 })
  const headings = await recordHeadings(page)
  let answered = false
  page.on('response', (response) => {
    if (response.url().endsWith('/api/auth/session')) answered = true
  })
  await page.goto('/')
  await expect(page.locator('h1')).toHaveText(HOME_EN)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  expect(answered).toBe(false)

  await expect(accountLink(page, 'Account')).toBeVisible()
  expect(await headings()).toEqual([HOME_EN])
})

test('语言选择：协议在新标签页打开，沿用这次访问选的语言', async ({ page }) => {
  await page.goto('/register')
  await page.getByRole('button', { name: 'English' }).click()
  const opened = page.waitForEvent('popup')
  await page.getByRole('link', { name: 'Terms of Service' }).click()
  const terms = await opened
  await expect(terms.locator('html')).toHaveAttribute('lang', 'en')
})
