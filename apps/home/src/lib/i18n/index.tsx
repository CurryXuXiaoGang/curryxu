import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useBackCacheRestore } from '../../components/useBackCacheRestore'
import { createAuthApi } from '../auth-api/client'
import type { Result, Session } from '../auth-api/types'
import { useLoginStarting } from '../session-changed'
import {
  detectLang,
  dropLegacyLang,
  isVisitLangTied,
  readAccountLang,
  readVisitLang,
  storeAccountLang,
  storeVisitLang,
  tieVisitLang,
  type Lang,
} from './detect'
import { en } from './en'
import { zh, type Messages } from './zh'

export type { Lang } from './detect'
export type { MessageKey, Messages } from './zh'

type I18n = {
  lang: Lang
  t: Messages
  /** 这一页的语言是固定的：不给切换 */
  fixed: boolean
  setLang(lang: Lang): void
  /** 发会话查询时调用，拿到的函数在答复到达时调用 */
  beginSessionQuery(): (result: Result<Session>) => void
  /** 得知已经登录时调用：这次访问点的从此算登录期间用过的。马上跳走时页眉收不到答复，靠它记 */
  tieVisit(): void
  /** 退出或注销成功、会话失效时调用：马上忘掉账号语言和这次访问点的 */
  forgetAccount(): void
}

const DICTIONARIES: Record<Lang, Messages> = { zh, en }
const I18nContext = createContext<I18n | null>(null)

const htmlLang = (lang: Lang) => (lang === 'zh' ? 'zh-CN' : 'en')

/**
 * 这次访问点的优先，其次本机记着的账号语言，再次浏览器语言；同时设置 <html lang>。
 * fixed：只固定这一页的显示语言，账号语言照别的页一样记
 */
export function I18nProvider({ children, fixed }: { children: ReactNode; fixed?: Lang }) {
  const [lang, setState] = useState<Lang>(() => {
    dropLegacyLang()
    return readVisitLang() ?? readAccountLang() ?? detectLang(navigator)
  })
  // 禁止存储时访问选择只剩内存里这一份
  const visit = useRef(readVisitLang())
  // 同上：禁止存储时「登录着的时候用过」只记在内存里
  const tied = useRef(false)
  const unsaved = useRef(false)
  // 还不知道登录状态时点过、没等到答复处理：查询失败不清，之后重查到了照样算数
  const unresolved = useRef(false)
  const status = useRef<'unknown' | Session['status']>('unknown')
  // 退出过几次：之前发出的查询，答复里还是退出前的账号
  const signOuts = useRef(0)
  const setVisit = useCallback((next: Lang | null) => {
    visit.current = next
    tied.current = false
    storeVisitLang(next)
    unsaved.current = readVisitLang() !== next
  }, [])
  const tieVisit = useCallback(() => {
    tied.current = visit.current !== null
    tieVisitLang()
  }, [])
  // 账号优先于访问选择，所以记到账号时要删掉它。保存不等结果：下次打开以账号里的为准
  const saveToAccount = useCallback(
    (next: Lang) => {
      setVisit(null)
      storeAccountLang(next)
      void createAuthApi({ lang: next }).setLanguage(next)
    },
    [setVisit],
  )
  const beginSessionQuery = useCallback(() => {
    status.current = 'unknown'
    const signOutsBefore = signOuts.current
    return (result: Result<Session>) => {
      if (!result.ok || signOuts.current !== signOutsBefore) return
      const session = result.value
      // 答复前点过的，这次答复不能盖掉它
      const clicked = unresolved.current
      unresolved.current = false
      status.current = session.status
      const account = session.status === 'anonymous' ? undefined : session.user.language
      // 答复前点过的，这时才知道要记到账号；点过就一定有访问选择
      if (session.status === 'active' && clicked) return saveToAccount(visit.current!)
      if (session.status === 'active' && account) setVisit(null)
      else if (clicked) setVisit(visit.current)
      // 会话没了：登录着的时候用过的选择一起忘掉；刚点的是未登录的选择，留着
      else if (session.status === 'anonymous' && (tied.current || isVisitLangTied())) setVisit(null)
      if (session.status !== 'anonymous') tieVisit()
      storeAccountLang(account ?? null)
      if (!clicked) setState(visit.current ?? account ?? detectLang(navigator))
    }
  }, [saveToAccount, setVisit, tieVisit])
  // 登录前点的不记到账号
  const dropUnresolved = useCallback(() => {
    unresolved.current = false
  }, [])
  useLoginStarting(dropUnresolved)
  const forgetAccount = useCallback(() => {
    dropUnresolved()
    signOuts.current += 1
    status.current = 'anonymous'
    setVisit(null)
    storeAccountLang(null)
  }, [dropUnresolved, setVisit])
  // 别的页面里可能改过语言。用捕获阶段：要赶在页面自己重新查登录状态之前换好语言和接口
  const restoreLang = useCallback(() => {
    if (!unsaved.current) {
      visit.current = readVisitLang()
      // 别的页面可能已经换过选择，是不是登录时用过的看存储里的记号
      tied.current = false
    }
    // 离开期间可能在别的页面登录、退出过：之前点的不能记到现在这个账号
    dropUnresolved()
    const stored = visit.current ?? readAccountLang()
    if (stored) setState(stored)
  }, [dropUnresolved])
  useBackCacheRestore(restoreLang, true)
  const shown = fixed ?? lang
  useLayoutEffect(() => {
    document.documentElement.lang = htmlLang(shown)
  }, [shown])
  const i18n = useMemo<I18n>(
    () => ({
      lang: shown,
      t: DICTIONARIES[shown],
      fixed: fixed !== undefined,
      beginSessionQuery,
      forgetAccount,
      tieVisit,
      setLang(next) {
        if (status.current === 'unknown') unresolved.current = true
        if (status.current === 'active') {
          saveToAccount(next)
        } else {
          setVisit(next)
          if (status.current === 'terms_required') tieVisit()
        }
        setState(next)
      },
    }),
    [shown, fixed, beginSessionQuery, forgetAccount, saveToAccount, setVisit, tieVisit],
  )
  return <I18nContext.Provider value={i18n}>{children}</I18nContext.Provider>
}

export function useI18n(): I18n {
  const i18n = useContext(I18nContext)
  if (!i18n) throw new Error('useI18n 要在 I18nProvider 里使用')
  return i18n
}
