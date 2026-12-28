import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../lib/i18n'
import { Shell } from './Shell'

const account = (language?: unknown, status = 'active') => ({
  status,
  user: { id: '1', email: 'alice@example.com', nickname: '小艾', language },
  mfa: false,
})
const guest = { status: 'anonymous' }

const flush = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))

/** 浏览器首选中文；每次查询挂起，由用例决定何时答复 */
function open() {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  const answers: ((response: Response) => void)[] = []
  const fetch = vi.fn(() => new Promise<Response>((resolve) => answers.push(resolve)))
  vi.stubGlobal('fetch', fetch)
  render(
    <I18nProvider>
      <Shell>
        <input aria-label="邮箱" />
      </Shell>
    </I18nProvider>,
  )
  const answer = async (body: unknown, status = 200, index = 0) => {
    answers[index]!(new Response(JSON.stringify(body), { status }))
    await flush()
  }
  return { fetch, answer }
}

const lang = () => document.documentElement.lang
const click = (name: string) =>
  fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name }))
const restore = () =>
  act(() => {
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  })

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('打开页面时账号语言的取得', () => {
  it('打开页面时账号语言的取得 / 老用户打开不闪', async () => {
    localStorage.setItem('accountLang', 'en')
    const { fetch, answer } = open()
    expect(lang()).toBe('en')
    await answer(account('en'))
    expect(lang()).toBe('en')
    expect(localStorage.getItem('accountLang')).toBe('en')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('打开页面时账号语言的取得 / 会话已失效', async () => {
    localStorage.setItem('accountLang', 'en')
    const { answer } = open()
    await answer(guest)
    expect(lang()).toBe('zh-CN')
    expect(localStorage.getItem('accountLang')).toBeNull()
  })

  it('打开页面时账号语言的取得 / 登录服务连不上', async () => {
    localStorage.setItem('accountLang', 'en')
    const { answer } = open()
    await answer({}, 500)
    expect(lang()).toBe('en')
    expect(localStorage.getItem('accountLang')).toBe('en')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([
    ['旧登录服务没有账号语言', undefined],
    ['不认识的值', 'fr'],
    ['不是字符串', 1],
  ])('打开页面时账号语言的取得 / %s', async (_, language) => {
    localStorage.setItem('accountLang', 'en')
    const { answer } = open()
    await answer(account(language))
    expect(lang()).toBe('zh-CN')
    expect(localStorage.getItem('accountLang')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('打开页面时账号语言的取得 / 填到一半语言变了', async () => {
    const { answer } = open()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a@b.c' } })
    await answer(account('en'))
    expect(lang()).toBe('en')
    expect(screen.getByRole('textbox')).toHaveValue('a@b.c')
    expect(localStorage.getItem('accountLang')).toBe('en')
  })
})

describe('登录后的语言跟着账号走', () => {
  it('登录后的语言跟着账号走 / 登录了但没改过', async () => {
    sessionStorage.setItem('visitLang', 'en')
    const { answer } = open()
    await answer(account())
    expect(lang()).toBe('en')
    expect(sessionStorage.getItem('visitLang')).toBe('en')
    expect(localStorage.getItem('accountLang')).toBeNull()
  })

  it('登录后的语言跟着账号走 / 账号里的选择盖过登录前点的', async () => {
    sessionStorage.setItem('visitLang', 'en')
    const { answer } = open()
    await answer(account('zh'))
    expect(lang()).toBe('zh-CN')
    expect(sessionStorage.getItem('visitLang')).toBeNull()
    expect(localStorage.getItem('accountLang')).toBe('zh')
  })

  it.each([
    ['这次访问点过的优先', 'en', 'en'],
    ['没点过用账号里的', null, 'zh-CN'],
  ])('登录后的语言跟着账号走 / 没同意新协议时点的：%s', async (_, visit, expected) => {
    if (visit) sessionStorage.setItem('visitLang', visit)
    const { answer } = open()
    await answer(account('zh', 'terms_required'))
    expect(lang()).toBe(expected)
    expect(sessionStorage.getItem('visitLang')).toBe(visit)
    expect(localStorage.getItem('accountLang')).toBe('zh')
  })
})

describe('答复前点过语言', () => {
  it.each([
    ['未登录', guest],
    ['账号语言是中文', account('zh')],
    ['没同意新协议', account('zh', 'terms_required')],
  ])('切换不等待也不报错 / 存储禁用时答复不换回：%s', async (_, body) => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('denied', 'SecurityError')
      })
    }
    const { answer } = open()
    click('English')
    await answer(body)
    expect(lang()).toBe('en')
  })
})

describe('从后退缓存回来', () => {
  async function openAnswered(body: unknown) {
    const opened = open()
    await opened.answer(body)
    return opened
  }

  it('打开页面时账号语言的取得：恢复时查询失败，语言不变', async () => {
    const { answer } = await openAnswered(account('en'))
    restore()
    await answer({}, 500, 1)
    expect(lang()).toBe('en')
    expect(localStorage.getItem('accountLang')).toBe('en')
  })

  it('打开页面时账号语言的取得：没有访问选择时用别的页面记下的账号语言', async () => {
    const { answer } = await openAnswered(guest)
    localStorage.setItem('accountLang', 'en')
    restore()
    expect(lang()).toBe('en')
    await answer(account('en'), 200, 1)
    expect(lang()).toBe('en')
  })

  it('语言选择：别的页面里点的，恢复后的答复不换回', async () => {
    const { answer } = await openAnswered(guest)
    sessionStorage.setItem('visitLang', 'en')
    restore()
    await answer(guest, 200, 1)
    expect(lang()).toBe('en')
  })

  it('语言选择：别的页面里删掉的访问选择，恢复后的答复不再用', async () => {
    sessionStorage.setItem('visitLang', 'en')
    const { answer } = await openAnswered(guest)
    sessionStorage.removeItem('visitLang')
    restore()
    await answer(guest, 200, 1)
    expect(lang()).toBe('zh-CN')
  })

  it('语言选择：存储禁用时恢复后仍是点过的语言', async () => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('denied', 'SecurityError')
      })
    }
    const { answer } = await openAnswered(guest)
    click('English')
    restore()
    await answer(guest, 200, 1)
    expect(lang()).toBe('en')
  })
})
