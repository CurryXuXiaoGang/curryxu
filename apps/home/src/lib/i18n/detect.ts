export type Lang = 'zh' | 'en'

/** 首选语言以 zh 开头或取不到时用中文，其余用英文。 */
export function detectLang(nav: { languages?: readonly string[]; language?: string }): Lang {
  const preferred = nav.languages?.[0] || nav.language || ''
  return preferred === '' || preferred.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}
