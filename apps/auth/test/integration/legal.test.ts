import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hashPassword } from '../../src/auth/password.util'
import { LEGAL_VERSION } from '../../src/legal/legal.service'
import { startTestApp, type TestApp } from './harness'

interface Document {
  version: string
  html: string
  language: string
}

// 期望值由测试自己从仓库原文换算，不调用被测的替换函数
const releaseDate = new Date(`${LEGAL_VERSION}T00:00:00Z`)
const longDate = (locale: string) =>
  releaseDate.toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'UTC' })

function expected(type: 'terms' | 'privacy', language: 'zh' | 'en'): string {
  const path = join(__dirname, '../../src/legal/content', `${type}.${language}.html`)
  return readFileSync(path, 'utf8')
    .replaceAll('{{DATE}}', LEGAL_VERSION)
    .replaceAll('{{DATE_ZH}}', longDate('zh-CN'))
    .replaceAll('{{DATE_EN}}', longDate('en-US'))
}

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
    expect(doc).toMatchObject({ version: LEGAL_VERSION, language: 'zh' })
    expect(doc.html).toBe(expected('terms', 'zh'))
    expect(doc.html).not.toContain('{{')
  })

  it('英文请求返回英文隐私政策', async () => {
    const doc = await fetchDocument('privacy', 'en-US,en;q=0.9')
    expect(doc.language).toBe('en')
    expect(doc.html).toBe(expected('privacy', 'en'))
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
    expect(doc.html).toBe(expected(type, language))
  })
})

describe('查询协议当前版本', () => {
  it('返回当前版本号', async () => {
    const res = await testApp.http.get('/api/legal/version').expect(200)
    expect(res.body).toEqual({ termsVersion: LEGAL_VERSION, privacyVersion: LEGAL_VERSION })
  })

  it('版本号与语言无关且与全文一致', async () => {
    for (const language of ['zh', 'en']) {
      const res = await testApp.http
        .get('/api/legal/version')
        .set('Accept-Language', language)
        .expect(200)
      expect(res.body).toEqual({ termsVersion: LEGAL_VERSION, privacyVersion: LEGAL_VERSION })
      for (const type of ['terms', 'privacy'] as const) {
        expect((await fetchDocument(type, language)).version).toBe(LEGAL_VERSION)
      }
    }
  })
})

describe('载明两个登录 Cookie', () => {
  it('时长与实际一致', async () => {
    const email = 'cookie@example.com'
    const password = 'Passw0rd1'
    await testApp.dataSource.query(
      'INSERT INTO users (email, password_hash, terms_version) VALUES ($1, $2, $3)',
      [email, await hashPassword(password), LEGAL_VERSION],
    )

    const res = await testApp.http.post('/api/auth/login').send({ email, password }).expect(200)

    const maxAge = (name: string) => {
      const cookie = (res.get('Set-Cookie') ?? []).find((c) => c.startsWith(`${name}=`))
      return Number(cookie?.match(/Max-Age=(\d+)/)?.[1])
    }
    const access = maxAge('cx_access')
    const refresh = maxAge('cx_refresh')
    expect(access).toBe(900)
    expect(refresh).toBe(34_560_000)

    for (const [language, minutes, days] of [
      ['zh', '分钟', '天'],
      ['en', ' minutes', ' days'],
    ]) {
      const { html } = await fetchDocument('privacy', language)
      const row = (name: string) => html.match(new RegExp(`<tr><td>${name}</td>.*?</tr>`))?.[0]
      expect(row('cx_access')).toContain(`<td>${access / 60}${minutes}</td>`)
      expect(row('cx_refresh')).toContain(`${refresh / 86_400}${days}`)
    }
  })
})
