import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'

const EMAIL = 'alice@example.com'

/** 从页面里发请求，Cookie 与 Origin 都由浏览器处理 */
function post(page: Page, op: string, body: object) {
  return page.evaluate(
    async ([path, json]) => {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: json,
      })
      return { status: response.status, body: await response.json() }
    },
    [`/api/${op}`, JSON.stringify(body)] as const,
  )
}

test('凭据不外泄：注册后浏览器存下两个 Cookie，页面脚本读不到', async ({ page, context, auth }) => {
  await page.goto('/')
  await post(page, 'auth/email/send-code', { email: EMAIL, purpose: 'register' })
  const registered = await post(page, 'auth/register', {
    email: EMAIL,
    code: auth.codeFor(EMAIL, 'register'),
    password: 'abc12345',
    nickname: '小艾',
    termsVersion: '2026-12-25',
  })
  expect(registered.body).toEqual({ status: 'active' })

  const cookies = await context.cookies(['https://curryxu.com/api/auth/session'])
  expect(
    cookies
      .map(({ name, domain, path, httpOnly, secure, sameSite }) =>
        [name, domain, path, httpOnly, secure, sameSite].join(' '),
      )
      .sort(),
  ).toEqual([
    'cx_access .curryxu.com / true true Lax',
    'cx_refresh curryxu.com /api/auth true true Strict',
  ])
  expect(await page.evaluate(() => document.cookie)).toBe('')
})

test('发送邮箱验证码：同一用途要等冷却，拨快假服务的时钟后可以再发', async ({ page, auth }) => {
  // 上一个测试给同一邮箱发过验证码：能发出去说明每个测试前都重置了
  await page.goto('/')
  const send = (purpose: string) =>
    post(page, 'auth/email/send-code', { email: EMAIL, purpose }).then(({ status }) => status)
  expect(await send('register')).toBe(200)
  expect(await send('register')).toBe(429)
  expect(await send('reset_password')).toBe(200)
  auth.advance(60_000)
  expect(await send('register')).toBe(200)
})
