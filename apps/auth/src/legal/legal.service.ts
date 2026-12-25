import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Injectable } from '@nestjs/common'
import type { Language } from '../i18n/language'
import { currentLanguage } from '../i18n/language-context'

// 换协议文案必须同时改版本号，否则已同意旧文案的账号不会被要求重新同意
export const LEGAL_VERSION = '2026-12-23'

export type LegalDocumentType = 'terms' | 'privacy'

// 启动时读进内存：文件缺失应当让启动失败，而不是等到有人请求
function read(type: LegalDocumentType): Record<Language, string> {
  const load = (language: Language) =>
    readFileSync(join(__dirname, 'content', `${type}.${language}.html`), 'utf8')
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
