import type { Page } from '@playwright/test'
import { TOTP_CODE } from './support/fake-auth/state.ts'
import { expect, test } from './support/fixtures.ts'
import { ALICE, expectAccessible, recordOutput, signIn, tabTo } from './support/pages.ts'

const ACCOUNT = 'https://curryxu.com/account'
const BLOG = 'https://blog.curryxu.com/'
const LOGIN_TO_ACCOUNT = `/login?next=${encodeURIComponent(ACCOUNT)}`
const MFA_TO_BLOG = `/login?mfa=1&next=${encodeURIComponent(BLOG)}`
const WRONG_CODE = '000000'
const RECOVERY_CODE = /^[a-z2-7]{5}-[a-z2-7]{5}$/
const SUPPORT = 'support@curryxu.com'

/** 从切换按钮按 Tab 走到求助邮箱：是 mailto 链接，手机上够点 */
async function expectHelpLink(page: Page, toggle: string) {
  await page.getByRole('button', { name: toggle }).focus()
  await tabTo(page, SUPPORT)
  const link = page.getByRole('link', { name: SUPPORT })
  await expect(link).toHaveAttribute('href', `mailto:${SUPPORT}`)
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)
}

/** 登录页填邮箱密码并提交；已开启两步验证的账号停在验证码这一步 */
async function submitPassword(page: Page) {
  await page.getByLabel('邮箱').fill(ALICE.email)
  await page.getByLabel('密码', { exact: true }).fill(ALICE.password)
  await page.getByRole('button', { name: '登录' }).click()
}

async function signInWithCode(page: Page) {
  await page.goto('/login')
  await submitPassword(page)
  await page.getByLabel('验证码').fill(TOTP_CODE)
  await page.getByRole('button', { name: '登录' }).click()
  await page.waitForURL('https://curryxu.com/')
}

async function readRecoveryCodes(page: Page) {
  const items = page.getByRole('listitem').filter({ hasText: RECOVERY_CODE })
  await expect(items).toHaveCount(10)
  return items.allTextContents()
}

/** 用当前会话直接调登录服务，成功才返回 */
async function post(page: Page, op: string, body: object) {
  const status = await page.evaluate(
    async ([url, json]) => {
      const headers = { 'content-type': 'application/json' }
      return (await fetch(url, { method: 'POST', headers, body: json })).status
    },
    [`/api/auth/${op}`, JSON.stringify(body)],
  )
  expect(status, op).toBeLessThan(300)
}

test.describe('中文', () => {
  test.use({ locale: 'zh-CN' })

  test('两步验证界面的安全与可访问性 / 不外泄 / 两步登录：只用键盘开启、退出、两步登录、关闭', async ({
    page,
    auth,
  }) => {
    auth.seedUser(ALICE)
    const seen = await recordOutput(page)
    const secrets = [ALICE.password, TOTP_CODE]
    const status = page.getByRole('heading', { name: /^两步验证/ })
    const stored = () =>
      page.evaluate(async () => ({
        local: JSON.stringify({ ...localStorage }),
        session: JSON.stringify({ ...sessionStorage }),
        cookie: document.cookie,
        databases: await indexedDB.databases(),
      }))
    const expectNothingStored = async () => {
      const found = await stored()
      expect(found.cookie).toBe('')
      expect(found.databases).toEqual([])
      const text = found.local + found.session
      for (const secret of secrets) expect(text).not.toContain(secret)
    }

    // 开启
    await signIn(page)
    await page.goto('/account')
    await expect(status).toHaveText('两步验证 未开启')
    await tabTo(page, '开启')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: '开启两步验证' })).toBeFocused()
    await tabTo(page, '密码')
    await page.keyboard.type(ALICE.password)
    await tabTo(page, '下一步')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: '添加到验证器' })).toBeFocused()
    const secret = (await page.locator('code').textContent()) ?? ''
    expect(secret).toMatch(/^[A-Z2-7]{32}$/)
    secrets.push(secret)
    await expectNothingStored()
    await tabTo(page, '验证码')
    await page.keyboard.type(TOTP_CODE)
    await tabTo(page, '开启')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: '保存恢复码' })).toBeFocused()
    const codes = await readRecoveryCodes(page)
    secrets.push(...codes, ...codes.map((code) => code.replace('-', '')))
    await expectNothingStored()
    await tabTo(page, '我已保存')
    await page.keyboard.press('Enter')
    await expect(status).toHaveText('两步验证 已开启')
    await expect(status).toBeFocused()

    // 退出：按钮在名片里，排在两步验证前面
    await tabTo(page, '退出登录', 'Shift+Tab')
    await page.keyboard.press('Enter')
    await page.waitForURL('https://curryxu.com/')

    // 两步登录
    await page.goto(LOGIN_TO_ACCOUNT)
    await expect(page.getByLabel('邮箱')).toBeVisible()
    await tabTo(page, '邮箱')
    await page.keyboard.type(ALICE.email)
    await tabTo(page, '密码')
    await page.keyboard.type(ALICE.password)
    await page.keyboard.press('Enter')
    await expect(page.getByLabel('验证码')).toBeFocused()
    expect(page.url()).toBe(`https://curryxu.com${LOGIN_TO_ACCOUNT}`)
    await page.keyboard.type(TOTP_CODE)
    await tabTo(page, '登录')
    await page.keyboard.press('Enter')
    await page.waitForURL(ACCOUNT)
    await expect(status).toHaveText('两步验证 已开启')

    // 已登录时再开登录页会在会话存储里记下去向：确认下面查的不是空的
    await page.goto('/login')
    await page.waitForURL('https://curryxu.com/')
    expect((await stored()).session).not.toBe('{}')
    await expectNothingStored()

    // 关闭，验证码换成恢复码
    await page.goto('/account')
    await expect(status).toHaveText('两步验证 已开启')
    await tabTo(page, '关闭两步验证')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: '关闭两步验证' })).toBeFocused()
    await tabTo(page, '密码')
    await page.keyboard.type(ALICE.password)
    await tabTo(page, '改用恢复码')
    await page.keyboard.press('Enter')
    await expect(page.getByLabel('验证码')).toBeFocused()
    await page.keyboard.type(codes[0])
    await tabTo(page, '关闭两步验证')
    await page.keyboard.press('Enter')
    await expect(status).toHaveText('两步验证 未开启')
    await expect(status).toBeFocused()

    await expectNothingStored()
    const output = seen.join('\n')
    expect(output).toContain('https://curryxu.com/api/auth/totp/disable')
    for (const value of secrets) expect(output).not.toContain(value)
    expect(output).not.toMatch(/content security policy|securitypolicyviolation/i)
  })

  test('按要求重新做两步验证：旧会话被要求验证', async ({ page, context, auth }) => {
    auth.seedUser(ALICE)
    await signIn(page)
    const old = await context.cookies()
    // 在另一个会话里开启，原来的会话就是没通过两步验证的
    await context.clearCookies()
    await signIn(page)
    await post(page, 'totp/setup', { password: ALICE.password })
    await post(page, 'totp/enable', { code: TOTP_CODE })
    await context.clearCookies()
    await context.addCookies(old)

    await page.goto(MFA_TO_BLOG)
    await expect(page.getByLabel('密码', { exact: true })).toBeVisible()
    expect(page.url()).toBe(`https://curryxu.com${MFA_TO_BLOG}`)
    await submitPassword(page)
    await page.getByLabel('验证码').fill(TOTP_CODE)
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL(BLOG)
  })

  test('按要求重新做两步验证：已通过', async ({ page, auth }) => {
    auth.seedUser({ ...ALICE, totp: true })
    await signInWithCode(page)
    await page.goto(MFA_TO_BLOG)
    await page.waitForURL(BLOG)
    expect(auth.requests.filter(({ op }) => op === 'auth/refresh')).toHaveLength(1)
  })

  test('按要求重新做两步验证：账号未开启', async ({ page, auth }) => {
    auth.seedUser(ALICE)
    await signIn(page)
    await page.goto(MFA_TO_BLOG)
    await expect(page.getByRole('heading', { name: '需要先开启两步验证' })).toBeVisible()
    expect(page.url()).toBe(`https://curryxu.com${MFA_TO_BLOG}`)
    await page.getByRole('main').getByRole('link', { name: '账号' }).click()
    await page.waitForURL(ACCOUNT)
    await expect(page.getByRole('button', { name: '开启' })).toBeVisible()
  })

  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`320px ${colorScheme}`, () => {
      test.use({ viewport: { width: 320, height: 640 } })
      test.beforeEach(async ({ page }) => {
        // 减少动效：axe 不会测到颜色过渡的中间值
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      })

      test(`两步验证界面的安全与可访问性 / 小屏与无障碍：登录（${colorScheme}）`, async ({
        page,
        auth,
      }) => {
        auth.seedUser({ ...ALICE, totp: true })
        await page.goto('/login')
        await submitPassword(page)
        // 不按标签找：标签缺了要由 axe 报出来
        const code = page.locator('[name=code]')
        await expect(code).toBeFocused()
        await expectAccessible(page, '验证码')

        const signInButton = page.getByRole('button', { name: '登录' })
        await signInButton.click()
        await expect(page.getByRole('alert')).toHaveText('请输入验证码')
        await expectAccessible(page, '没填验证码')
        await code.fill(WRONG_CODE)
        await signInButton.click()
        await expect(page.getByRole('alert')).toHaveText(/验证码错误或已用过/)
        await expect(page.getByLabel('邮箱')).toHaveValue(ALICE.email)
        await expect(page.getByLabel('密码', { exact: true })).toHaveValue(ALICE.password)
        await expectAccessible(page, '验证码错误')

        await page.getByRole('button', { name: '改用恢复码' }).click()
        await expect(page.getByRole('button', { name: '改用验证器验证码' })).toBeVisible()
        await expectAccessible(page, '改用恢复码')
        await expectHelpLink(page, '改用验证器验证码')
      })

      test(`两步验证界面的安全与可访问性 / 小屏与无障碍：开启（${colorScheme}）`, async ({
        page,
        auth,
      }) => {
        auth.seedUser(ALICE)
        await signIn(page)
        await page.goto(MFA_TO_BLOG)
        await expect(page.getByRole('heading', { name: '需要先开启两步验证' })).toBeVisible()
        await expectAccessible(page, '需要先开启')

        await page.goto('/account')
        await expect(page.getByRole('heading', { name: '两步验证 未开启' })).toBeVisible()
        await expectAccessible(page, '未开启')
        await page.getByRole('button', { name: '开启' }).click()
        const password = page.locator('[name=totp-password]')
        await expect(password).toBeVisible()
        await expectAccessible(page, '密码')
        await password.fill('wrong-one')
        await page.getByRole('button', { name: '下一步' }).click()
        await expect(page.getByRole('alert')).toHaveText(/密码错误/)
        await expectAccessible(page, '密码错误')

        await password.fill(ALICE.password)
        await page.getByRole('button', { name: '下一步' }).click()
        await expect(page.getByRole('img', { name: '两步验证二维码' })).toBeVisible()
        await expectAccessible(page, '密钥与二维码')
        await page.locator('[name=totp-code]').fill(WRONG_CODE)
        await page.getByRole('button', { name: '开启' }).click()
        await expect(page.getByRole('alert')).toHaveText(/验证码错误或已用过/)
        await expectAccessible(page, '开启时验证码错误')

        await page.locator('[name=totp-code]').fill(TOTP_CODE)
        await page.getByRole('button', { name: '开启' }).click()
        await readRecoveryCodes(page)
        await expectAccessible(page, '恢复码')
        await page.getByRole('button', { name: '我已保存' }).click()
        await expect(page.getByRole('heading', { name: '两步验证 已开启' })).toBeVisible()
        await expectAccessible(page, '已开启')
      })

      test(`两步验证界面的安全与可访问性 / 小屏与无障碍 / 快用完：关闭与换恢复码（${colorScheme}）`, async ({
        page,
        auth,
      }) => {
        auth.seedUser({ ...ALICE, totp: true })
        await signInWithCode(page)
        await page.goto('/account')
        await page.getByRole('button', { name: '关闭两步验证' }).click()
        const password = page.locator('[name=totp-password]')
        const code = page.locator('[name=totp-code]')
        await expect(code).toBeVisible()
        await expectAccessible(page, '关闭')
        await password.fill(ALICE.password)
        await code.fill(WRONG_CODE)
        await page.getByRole('button', { name: '关闭两步验证' }).click()
        await expect(page.getByRole('alert')).toHaveText(/验证码错误或已用过/)
        await expectAccessible(page, '关闭时验证码错误')
        await page.getByRole('button', { name: '取消' }).click()

        const regenerate = async () => {
          await page.getByRole('button', { name: '重新生成恢复码' }).click()
          await password.fill(ALICE.password)
          await code.fill(TOTP_CODE)
        }
        await regenerate()
        await expectAccessible(page, '重新生成恢复码')
        await page.getByRole('button', { name: '重新生成恢复码' }).click()
        const codes = await readRecoveryCodes(page)
        await page.getByRole('button', { name: '我已保存' }).click()

        // 用掉 8 个；同一地址每分钟最多 10 次
        auth.advance(60_000)
        const { email, password: secret } = ALICE
        for (const used of codes.slice(2)) {
          await post(page, 'login', { email, password: secret, code: used })
        }
        await page.goto('/account')
        const low = page.getByText('恢复码只剩 2 个，请重新生成一组。')
        await expect(low).toBeVisible()
        await expectAccessible(page, '快用完')

        auth.advance(60_000)
        await regenerate()
        await page.getByRole('button', { name: '重新生成恢复码' }).click()
        const fresh = await readRecoveryCodes(page)
        expect(fresh.filter((value) => codes.includes(value))).toEqual([])
        await page.getByRole('button', { name: '我已保存' }).click()
        await expect(page.getByRole('heading', { name: '两步验证 已开启' })).toBeVisible()
        await expect(low).toHaveCount(0)

        await page.getByRole('button', { name: '关闭两步验证' }).click()
        await password.fill(ALICE.password)
        await code.fill(TOTP_CODE)
        await page.getByRole('button', { name: '关闭两步验证' }).click()
        await expect(page.getByRole('heading', { name: '两步验证 未开启' })).toBeVisible()
        await expectAccessible(page, '关闭之后')
      })
    })
  }
})

test.describe('英文', () => {
  test.use({ locale: 'en-US', viewport: { width: 320, height: 640 } })

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`登录时输入验证码：英文界面（${colorScheme}）`, async ({ page, auth }) => {
      auth.seedUser({ ...ALICE, totp: true })
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.goto('/login')
      await page.getByLabel('Email').fill(ALICE.email)
      await page.getByLabel('Password', { exact: true }).fill(ALICE.password)
      await page.getByRole('button', { name: 'Sign in' }).click()
      const code = page.getByLabel('Verification code')
      await expect(code).toBeFocused()
      await expect(page.getByRole('button', { name: 'Use a recovery code' })).toBeVisible()
      await code.fill(WRONG_CODE)
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(page.getByRole('alert')).toHaveText(/That code is wrong or already used/)
      await expectAccessible(page, '英文验证码错误')
      await expectHelpLink(page, 'Use a recovery code')
    })
  }
})
