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

/** 按 Tab（或 Shift+Tab）直到聚焦到这个控件；经过的每个控件都要有焦点环 */
export async function tabTo(page: Page, name: string | RegExp, key: 'Tab' | 'Shift+Tab' = 'Tab') {
  // 账号页从页眉到「注销账号」有十几个可聚焦项
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press(key)
    const focused = page.locator(':focus')
    await expect(focused).toHaveCSS('outline-style', 'solid')
    await expect(focused).toHaveCSS('outline-width', '2px')
    const label = await focused.evaluate((el) =>
      el instanceof HTMLInputElement ? el.labels?.[0]?.textContent : el.textContent,
    )
    const text = label?.trim() ?? ''
    if (typeof name === 'string' ? text === name : name.test(text)) return
  }
  throw new Error(`按 Tab 到不了「${name}」`)
}

/** 从现在起记下请求地址、页面地址和控制台内容（含脚本错误和 CSP 违规） */
export async function recordOutput(page: Page) {
  const seen: string[] = []
  page.on('request', (request) => seen.push(request.url()))
  page.on('framenavigated', (frame) => seen.push(frame.url()))
  page.on('console', (message) => seen.push(message.text()))
  page.on('pageerror', (error) => seen.push(`${error.message}\n${error.stack}`))
  await page.addInitScript(() => {
    // message.text() 里的对象只是截短的预览：另外把完整内容打出来，藏在深处的也查得到
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      const original = console[method].bind(console)
      console[method] = (...args: unknown[]) =>
        original(
          ...args.flatMap((arg) => {
            if (typeof arg !== 'object' || arg === null || arg instanceof Error) return [arg]
            try {
              return [JSON.stringify(arg), arg]
            } catch {
              return [arg]
            }
          }),
        )
    }
    document.addEventListener('securitypolicyviolation', (event) => {
      console.log(`securitypolicyviolation ${event.violatedDirective} ${event.blockedURI}`)
    })
  })
  return seen
}

/**
 * 页面上看得见的文字、图片和控件两两不重叠，文字和图不超出自己所在的控件。
 * 返回出问题的几处，没有问题是空数组。
 */
export function overlaps(page: Page) {
  return page.evaluate(() => {
    const CONTROL = 'a, button'
    const atoms: { el: Element; label: string; box: DOMRect }[] = []
    const visible = (el: Element) =>
      el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      // 只给读屏的内容裁得看不见，文字的排版框却还在
      getComputedStyle(el).clipPath !== 'inset(50%)' &&
      !el.closest('.skip-link')
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement!
      const text = node.textContent!.trim()
      if (!text || el.closest('svg, script') || !visible(el)) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const rect of range.getClientRects()) {
        // 字体的内容区比行盒高，上下各收掉 15%，不把相邻两行算作重叠
        const trim = rect.height * 0.15
        const box = new DOMRect(rect.x, rect.y + trim, rect.width, rect.height - 2 * trim)
        atoms.push({ el, label: text.slice(0, 20), box })
      }
    }
    for (const el of document.body.querySelectorAll(`img, svg, ${CONTROL}`)) {
      if (!visible(el)) continue
      atoms.push({
        el,
        label: `<${el.localName}> ${el.textContent}`,
        box: el.getBoundingClientRect(),
      })
    }

    const found: string[] = []
    atoms.forEach((a, i) => {
      const control = a.el.closest(CONTROL)?.getBoundingClientRect()
      if (control && (a.box.left < control.left - 1 || a.box.right > control.right + 1)) {
        found.push(`${a.label} 超出所在控件`)
      }
      for (const b of atoms.slice(i + 1)) {
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue
        const width = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left)
        const height = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)
        if (width > 1 && height > 1) found.push(`${a.label} × ${b.label}`)
      }
    })
    return found
  })
}

type Point = { x: number; y: number }

/**
 * 经 CDP 走浏览器自己的触摸输入管线：touch-action、滚动和点按都由浏览器决定。
 * 不用 Input.synthesizeScrollGesture：它在 Linux 上只发 touchstart 和 touchend，什么都不滚。
 */
export async function swipe(page: Page, from: Point, to: Point) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  await send('touchStart', [from])
  for (let i = 1; i <= 20; i++) {
    await send('touchMove', [
      { x: from.x + ((to.x - from.x) * i) / 20, y: from.y + ((to.y - from.y) * i) / 20 },
    ])
  }
  await send('touchEnd', [])
  await cdp.detach()
}
