import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider, useI18n } from '.'
import {
  detectLang,
  readAccountLang,
  readVisitLang,
  storeAccountLang,
  storeVisitLang,
} from './detect'
import { useLangBound } from './useLangBound'

describe('页面语言跟随访客选择：语言选择', () => {
  it.each([
    [{ languages: ['zh-CN', 'en'], language: 'zh-CN' }, 'zh'],
    [{ languages: ['zh-TW'], language: 'zh-TW' }, 'zh'],
    [{ languages: ['ZH-hk'], language: 'ZH-hk' }, 'zh'],
    [{ languages: [], language: '' }, 'zh'],
    [{}, 'zh'],
    [{ languages: ['en-US', 'zh-CN'], language: 'en-US' }, 'en'],
    [{ languages: ['fr'], language: 'fr' }, 'en'],
    [{ languages: [], language: 'en-GB' }, 'en'],
  ] as const)('页面语言跟随访客选择：%o → %s', (nav, lang) => {
    expect(detectLang(nav)).toBe(lang)
  })
})

describe('页面语言跟随访客选择：界面文字与 lang 属性', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.documentElement.lang = ''
  })

  it.each([
    ['en-US', 'en', 'en', 'Service is temporarily unavailable. Please try again later.'],
    ['zh-TW', 'zh', 'zh-CN', '服务暂时不可用，请稍后重试'],
  ])('页面语言跟随访客选择：首选语言 %s', (preferred, lang, htmlLang, unavailable) => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([preferred])
    const { result } = renderHook(() => useI18n(), { wrapper: I18nProvider })
    expect(result.current.lang).toBe(lang)
    expect(result.current.t.serviceUnavailable).toBe(unavailable)
    expect(document.documentElement.lang).toBe(htmlLang)
  })
})

describe('语言选择', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.documentElement.lang = ''
  })

  const browser = (preferred: string) =>
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([preferred])
  const open = () => renderHook(() => useI18n(), { wrapper: I18nProvider })

  it('页面语言跟随访客选择 / 选择优先于浏览器', () => {
    browser('en-US')
    sessionStorage.setItem('visitLang', 'zh')
    expect(open().result.current.lang).toBe('zh')
    expect(document.documentElement.lang).toBe('zh-CN')
  })

  it('语言选择 / 切换并记住', () => {
    browser('zh-CN')
    const first = open()
    act(() => first.result.current.setLang('en'))
    expect(first.result.current.lang).toBe('en')
    expect(first.result.current.t.retry).toBe('Try again')
    expect(document.documentElement.lang).toBe('en')
    expect(sessionStorage.getItem('visitLang')).toBe('en')
    expect(localStorage.getItem('lang')).toBeNull()
    expect(localStorage.getItem('accountLang')).toBeNull()
    first.unmount()
    expect(open().result.current.lang).toBe('en')
  })

  it('语言选择 / 下次打开回到系统语言', () => {
    browser('zh-CN')
    const first = open()
    act(() => first.result.current.setLang('en'))
    first.unmount()
    sessionStorage.clear()
    expect(open().result.current.lang).toBe('zh')
  })

  it('语言选择 / 以前记住的选择作废', () => {
    browser('zh-CN')
    localStorage.setItem('lang', 'en')
    expect(open().result.current.lang).toBe('zh')
    expect(localStorage.getItem('lang')).toBeNull()
  })

  it('语言选择：本机记着的账号语言优先于浏览器，这次访问的选择又优先于它', () => {
    browser('zh-CN')
    storeAccountLang('en')
    expect(localStorage.getItem('accountLang')).toBe('en')
    const first = open()
    expect(first.result.current.lang).toBe('en')
    first.unmount()
    storeVisitLang('zh')
    expect(open().result.current.lang).toBe('zh')
  })

  it('语言选择：存下的不是 zh 或 en 时当作没选过', () => {
    browser('en-US')
    sessionStorage.setItem('visitLang', 'fr')
    localStorage.setItem('accountLang', 'fr')
    expect(readVisitLang()).toBeNull()
    expect(readAccountLang()).toBeNull()
    expect(open().result.current.lang).toBe('en')
  })

  it('语言选择：传 null 删掉记录', () => {
    storeVisitLang('en')
    storeAccountLang('en')
    storeVisitLang(null)
    storeAccountLang(null)
    expect(sessionStorage.getItem('visitLang')).toBeNull()
    expect(localStorage.getItem('accountLang')).toBeNull()
  })

  const pageshow = (persisted: boolean) =>
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }))
    })

  it('语言选择 / 从后退缓存回来时跟上别的页面里的选择', () => {
    browser('en-US')
    const { result } = open()
    sessionStorage.setItem('visitLang', 'zh')
    pageshow(false)
    expect(result.current.lang).toBe('en')
    pageshow(true)
    expect(result.current.lang).toBe('zh')
    expect(document.documentElement.lang).toBe('zh-CN')
  })

  it('语言选择 / 从后退缓存回来时没有存下的语言：保持当前语言', () => {
    browser('zh-CN')
    const { result } = open()
    act(() => result.current.setLang('en'))
    sessionStorage.clear()
    pageshow(true)
    expect(result.current.lang).toBe('en')
  })

  it('语言选择 / 浏览器禁止本地存储', () => {
    browser('en-US')
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked)
    const { result } = open()
    expect(result.current.lang).toBe('en')
    act(() => result.current.setLang('zh'))
    expect(result.current.lang).toBe('zh')
    expect(() => storeAccountLang('en')).not.toThrow()
    expect(() => storeAccountLang(null)).not.toThrow()
    expect(() => storeVisitLang(null)).not.toThrow()
    expect(getItem).toHaveBeenCalled()
    expect(setItem).toHaveBeenCalled()
    expect(removeItem).toHaveBeenCalled()
  })
})

describe('页面语言跟随访客选择 / 按语言绑定的提示（useLangBound）', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  function open() {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
    return renderHook(
      () => {
        const [value, setValue] = useLangBound<string>()
        return { value, setValue, setLang: useI18n().setLang }
      },
      { wrapper: I18nProvider },
    )
  }

  it('填到一半切换：切换后清空，切回来也不复活', () => {
    const { result } = open()
    act(() => result.current.setValue('提示'))
    act(() => result.current.setValue((prev) => `${prev}一`))
    expect(result.current.value).toBe('提示一')
    act(() => result.current.setLang('en'))
    expect(result.current.value).toBeNull()
    act(() => result.current.setLang('zh'))
    expect(result.current.value).toBeNull()
  })

  it('填到一半切换：切换前拿到的 setter 写不进来，也盖不掉新语言的值', () => {
    const { result } = open()
    const stale = result.current.setValue
    act(() => result.current.setLang('en'))
    act(() => stale('旧语言'))
    expect(result.current.value).toBeNull()
    act(() => result.current.setValue('new'))
    act(() => stale('旧语言'))
    expect(result.current.value).toBe('new')
    act(() => result.current.setLang('zh'))
    act(() => stale('旧语言'))
    expect(result.current.value).toBeNull()
  })
})
