import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Injectable } from '@nestjs/common'
import type { Language } from '../i18n/language'
import { currentLanguage } from '../i18n/language-context'

// 换协议文案必须同时改版本号，否则已同意旧文案的账号不会被要求重新同意
export const LEGAL_VERSION = '2027-01-02'

export type LegalDocumentType = 'terms' | 'privacy'

// 把正文里的日期占位换成版本号对应的日期。版本号写错或占位没换干净就抛错，不能让用户看到
export function renderLegalDocument(template: string, version: string): string {
  const date = new Date(`${version}T00:00:00Z`)
  // 往返比对同时挡住格式不对和 2027-02-30 这类会被进位的日期
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== version) {
    throw new Error(`协议版本号不是真实日期：${version}`)
  }
  const format = (locale: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(date)
  const html = template
    .replaceAll('{{DATE}}', version)
    .replaceAll('{{DATE_ZH}}', format('zh-CN'))
    .replaceAll('{{DATE_EN}}', format('en-US'))
  if (html.includes('{{')) throw new Error('协议正文里有无法识别的占位')
  return html
}

// 启动时读进内存并换好日期：文件缺失或占位有误应当让启动失败，而不是等到有人请求
function read(type: LegalDocumentType): Record<Language, string> {
  const load = (language: Language) =>
    renderLegalDocument(
      readFileSync(join(__dirname, 'content', `${type}.${language}.html`), 'utf8'),
      LEGAL_VERSION,
    )
  return { zh: load('zh'), en: load('en') }
}

@Injectable()
export class LegalService {
  private readonly documents = { terms: read('terms'), privacy: read('privacy') }

  getDocument(type: LegalDocumentType, language: Language = currentLanguage()) {
    return { version: LEGAL_VERSION, html: this.documents[type][language], language }
  }

  getVersion() {
    return { termsVersion: LEGAL_VERSION, privacyVersion: LEGAL_VERSION }
  }
}
