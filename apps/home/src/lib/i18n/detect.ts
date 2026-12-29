export type Lang = 'zh' | 'en'

/** 首选语言以 zh 开头或取不到时用中文，其余用英文。 */
export function detectLang(nav: { languages?: readonly string[]; language?: string }): Lang {
  const preferred = nav.languages?.[0] || nav.language || ''
  return preferred === '' || preferred.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

type Area = 'localStorage' | 'sessionStorage'

/** 没记过、值不认识、浏览器禁止存储，都返回 null */
function read(area: Area, key: string): Lang | null {
  try {
    const stored = window[area].getItem(key)
    return stored === 'zh' || stored === 'en' ? stored : null
  } catch {
    return null
  }
}

function write(area: Area, key: string, lang: Lang | null): void {
  try {
    if (lang) window[area].setItem(key, lang)
    else window[area].removeItem(key)
  } catch {
    // 记不住也要能切换
  }
}

/** 这次访问里点的：关掉标签页就该忘掉 */
export const readVisitLang = () => read('sessionStorage', 'visitLang')

// 记在选择本身上：这个选择是在登录着的时候用过的，会话一没就跟着忘掉。没点过选择就什么都不记
const TIED = 'visitLangSignedIn'

export function storeVisitLang(lang: Lang | null): void {
  write('sessionStorage', 'visitLang', lang)
  // 新的选择重新算，删掉的选择不留记号
  write('sessionStorage', TIED, null)
}

export const isVisitLangTied = () => read('sessionStorage', TIED) !== null

export function tieVisitLang(): void {
  const lang = readVisitLang()
  if (lang) write('sessionStorage', TIED, lang)
}

/** 账号里的语言在本机的副本：打开页面时不用等会话答复 */
export const readAccountLang = () => read('localStorage', 'accountLang')
export const storeAccountLang = (lang: Lang | null) => write('localStorage', 'accountLang', lang)

/** 旧版把访客的选择长期记在 lang 里，这些选择已作废 */
export const dropLegacyLang = () => write('localStorage', 'lang', null)
