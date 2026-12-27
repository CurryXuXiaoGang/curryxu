export type Lang = 'zh' | 'en'

/** 首选语言以 zh 开头或取不到时用中文，其余用英文。 */
export function detectLang(nav: { languages?: readonly string[]; language?: string }): Lang {
  const preferred = nav.languages?.[0] || nav.language || ''
  return preferred === '' || preferred.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

/** 浏览器本地存储里记访客选的语言 */
export const STORAGE_KEY = 'lang'

/** 没选过、值不认识、浏览器禁止本地存储，都返回 null */
export function readStoredLang(): Lang | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return stored === 'zh' || stored === 'en' ? stored : null
  } catch {
    return null
  }
}

export function storeLang(lang: Lang): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang)
  } catch {
    // 记不住也要能切换
  }
}
