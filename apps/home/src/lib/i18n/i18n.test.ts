import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider, useI18n } from '.'
import { detectLang } from './detect'

describe('页面语言跟随浏览器：语言选择', () => {
  it.each([
    [{ languages: ['zh-CN', 'en'], language: 'zh-CN' }, 'zh'],
    [{ languages: ['zh-TW'], language: 'zh-TW' }, 'zh'],
    [{ languages: ['ZH-hk'], language: 'ZH-hk' }, 'zh'],
    [{ languages: [], language: '' }, 'zh'],
    [{}, 'zh'],
    [{ languages: ['en-US', 'zh-CN'], language: 'en-US' }, 'en'],
    [{ languages: ['fr'], language: 'fr' }, 'en'],
    [{ languages: [], language: 'en-GB' }, 'en'],
  ] as const)('页面语言跟随浏览器：%o → %s', (nav, lang) => {
    expect(detectLang(nav)).toBe(lang)
  })
})

describe('页面语言跟随浏览器：界面文字与 lang 属性', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.documentElement.lang = ''
  })

  it.each([
    ['en-US', 'en', 'en', 'Service is temporarily unavailable. Please try again later.'],
    ['zh-TW', 'zh', 'zh-CN', '服务暂时不可用，请稍后重试'],
  ])('页面语言跟随浏览器：首选语言 %s', (preferred, lang, htmlLang, unavailable) => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([preferred])
    const { result } = renderHook(() => useI18n(), { wrapper: I18nProvider })
    expect(result.current.lang).toBe(lang)
    expect(result.current.t.serviceUnavailable).toBe(unavailable)
    expect(document.documentElement.lang).toBe(htmlLang)
  })
})
