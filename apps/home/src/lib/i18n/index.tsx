import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react'
import { detectLang, type Lang } from './detect'
import { en } from './en'
import { zh, type Messages } from './zh'

export type { Lang } from './detect'
export type { MessageKey, Messages } from './zh'

type I18n = { lang: Lang; t: Messages }

const DICTIONARIES: Record<Lang, Messages> = { zh, en }
const I18nContext = createContext<I18n | null>(null)

export const htmlLang = (lang: Lang) => (lang === 'zh' ? 'zh-CN' : 'en')

/** 浏览器语言对应的文字，不改 <html lang>；主页用 */
export function detectMessages(): I18n {
  const lang = detectLang(navigator)
  return { lang, t: DICTIONARIES[lang] }
}

/** 包住跟随浏览器语言的页面，并设置 <html lang>；主页固定中文，不要包。 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [i18n] = useState(detectMessages)
  const { lang } = i18n
  useLayoutEffect(() => {
    document.documentElement.lang = htmlLang(lang)
  }, [lang])
  return <I18nContext.Provider value={i18n}>{children}</I18nContext.Provider>
}

export function useI18n(): I18n {
  const i18n = useContext(I18nContext)
  if (!i18n) throw new Error('useI18n 要在 I18nProvider 里使用')
  return i18n
}
