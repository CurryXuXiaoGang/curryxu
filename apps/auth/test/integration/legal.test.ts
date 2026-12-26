import { createHash } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startTestApp, type TestApp } from './harness'

const VERSION = '2026-12-23'
const SHA256 = {
  terms: {
    zh: '687ce261f7fbdc13bf685e3ab4fe4135e7d7b5ac040e743f471c26bed3a3c419',
    en: 'd86fbcd5373ade16be947bbd2f375dd60a5172e386de04a9dde61b2963c0f7b8',
  },
  privacy: {
    zh: '91536b2c113548911dbe9d6d58198007d96363996f90b276eea4c0eb9d4e7522',
    en: '0d940fa702460817b6090eacd311adda2f052b3bb379c51319f315aef9ca84ea',
  },
}

interface Document {
  version: string
  html: string
  language: string
}

const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex')

let testApp: TestApp

beforeAll(async () => {
  testApp = await startTestApp()
})
afterAll(async () => {
  await testApp?.close()
})

async function fetchDocument(type: 'terms' | 'privacy', acceptLanguage?: string) {
  const request = testApp.http.get(`/api/legal/${type}`)
  if (acceptLanguage) void request.set('Accept-Language', acceptLanguage)
  const res = await request.expect(200)
  return res.body as Document
}

describe('获取协议全文', () => {
  it('默认返回中文用户协议', async () => {
    const doc = await fetchDocument('terms')
    expect(Object.keys(doc).sort()).toEqual(['html', 'language', 'version'])
    expect(doc).toMatchObject({ version: VERSION, language: 'zh' })
    expect(sha256(doc.html)).toBe(SHA256.terms.zh)
  })

  it('英文请求返回英文隐私政策', async () => {
    const doc = await fetchDocument('privacy', 'en-US,en;q=0.9')
    expect(doc.language).toBe('en')
    expect(sha256(doc.html)).toBe(SHA256.privacy.en)
  })

  it('不支持的语言回退中文', async () => {
    const doc = await fetchDocument('terms', 'fr-FR')
    expect(doc.language).toBe('zh')
  })

  it.each([
    ['terms', 'en'],
    ['privacy', 'zh'],
  ] as const)('默认返回中文用户协议：%s.%s 同样逐字一致', async (type, language) => {
    const doc = await fetchDocument(type, language)
    expect(sha256(doc.html)).toBe(SHA256[type][language])
  })
})

describe('查询协议当前版本', () => {
  it('返回当前版本号', async () => {
    const res = await testApp.http.get('/api/legal/version').expect(200)
    expect(res.body).toEqual({ termsVersion: VERSION, privacyVersion: VERSION })
  })

  it('版本号与语言无关且与全文一致', async () => {
    for (const language of ['zh', 'en']) {
      const res = await testApp.http
        .get('/api/legal/version')
        .set('Accept-Language', language)
        .expect(200)
      expect(res.body).toEqual({ termsVersion: VERSION, privacyVersion: VERSION })
      for (const type of ['terms', 'privacy'] as const) {
        expect((await fetchDocument(type, language)).version).toBe(VERSION)
      }
    }
  })
})
