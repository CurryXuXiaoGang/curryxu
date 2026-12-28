import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useBackCacheRestore } from '../../components/useBackCacheRestore'
import {
  detectLang,
  dropLegacyLang,
  readAccountLang,
  readVisitLang,
  storeVisitLang,
  type Lang,
} from './detect'
import { en } from './en'
import { zh, type Messages } from './zh'

export type { Lang } from './detect'
export type { MessageKey, Messages } from './zh'

type I18n = { lang: Lang; t: Messages; setLang(lang: Lang): void }

const DICTIONARIES: Record<Lang, Messages> = { zh, en }
const I18nContext = createContext<I18n | null>(null)

const htmlLang = (lang: Lang) => (lang === 'zh' ? 'zh-CN' : 'en')

const readChosenLang = () => readVisitLang() ?? readAccountLang()

/** 这次访问点的优先，其次本机记着的账号语言，再次浏览器语言；同时设置 <html lang> */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setState] = useState<Lang>(() => {
    dropLegacyLang()
    return readChosenLang() ?? detectLang(navigator)
  })
  // 别的页面里可能改过语言。用捕获阶段：要赶在页面自己重新查登录状态之前换好语言和接口
  const restoreLang = useCallback(() => {
    const stored = readChosenLang()
    if (stored) setState(stored)
  }, [])
  useBackCacheRestore(restoreLang, true)
  useLayoutEffect(() => {
    document.documentElement.lang = htmlLang(lang)
  }, [lang])
  const i18n = useMemo<I18n>(
    () => ({
      lang,
      t: DICTIONARIES[lang],
      setLang(next) {
        storeVisitLang(next)
        setState(next)
      },
    }),
    [lang],
  )
  return <I18nContext.Provider value={i18n}>{children}</I18nContext.Provider>
}

export function useI18n(): I18n {
  const i18n = useContext(I18nContext)
  if (!i18n) throw new Error('useI18n 要在 I18nProvider 里使用')
  return i18n
}
