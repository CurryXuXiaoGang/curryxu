import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react'
import { detectLang, type Lang } from './detect'
import { en } from './en'
import { zh, type Messages } from './zh'

export type { Lang } from './detect'
export type { MessageKey, Messages } from './zh'

type I18n = { lang: Lang; t: Messages }

const DICTIONARIES: Record<Lang, Messages> = { zh, en }
const I18nContext = createContext<I18n | null>(null)

/** 包住跟随浏览器语言的页面，并设置 <html lang>；主页固定中文，不要包。 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang] = useState(() => detectLang(navigator))
  useLayoutEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
  }, [lang])
  return (
    <I18nContext.Provider value={{ lang, t: DICTIONARIES[lang] }}>{children}</I18nContext.Provider>
  )
}

export function useI18n(): I18n {
  const i18n = useContext(I18nContext)
  if (!i18n) throw new Error('useI18n 要在 I18nProvider 里使用')
  return i18n
}
