import { describe, expect, it } from 'vitest'
import { LEGAL_VERSION, LegalService, renderLegalDocument } from '../../src/legal/legal.service'

const service = new LegalService()
const TYPES = ['terms', 'privacy'] as const
const TAGS = 'html head meta title style body h1 p strong table tr th td'.split(' ')

// 测试自己换算发布日期，不调用被测函数
const [year, month, day] = LEGAL_VERSION.split('-').map(Number)
const DATE_ZH = `${year}年${month}月${day}日`
const DATE_EN = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
})

const html = (type: (typeof TYPES)[number], language: 'zh' | 'en') =>
  service.getDocument(type, language).html

// 起始和结束标签，含属性部分；<!DOCTYPE> 不算元素
const tags = (source: string) => [...source.matchAll(/<\/?([a-zA-Z][\w-]*)([^>]*)>/g)]
const count = (source: string, name: string) =>
  tags(source).filter((tag) => tag[0].startsWith(`<${name}`) && tag[1] === name).length

describe('发布日期占位', () => {
  it('三种占位的每一处都换成版本号对应的日期', () => {
    expect(renderLegalDocument('{{DATE}}|{{DATE_ZH}}|{{DATE_EN}}|{{DATE}}', '2027-01-05')).toBe(
      '2027-01-05|2027年1月5日|January 5, 2027|2027-01-05',
    )
  })

  it.each(['2027-1-5', '2027-02-30', ''])('版本号 %j 不是真实日期时抛错', (version) => {
    expect(() => renderLegalDocument('{{DATE}}', version)).toThrow(Error)
  })

  it('换完仍有占位时抛错', () => {
    expect(() => renderLegalDocument('{{DATE_CN}}', '2027-01-05')).toThrow(Error)
  })
})

describe.each(TYPES)('正文版本号一致：四份正文与接口版本号相同（%s）', (type) => {
  it('中文正文载明版本号和生效日期', () => {
    expect(html(type, 'zh')).toContain(`版本号：${LEGAL_VERSION}（V3.3）`)
    expect(html(type, 'zh')).toContain(`生效日期：${DATE_ZH}`)
    expect(html(type, 'zh')).not.toContain('{{')
  })

  it('英文正文载明版本号和生效日期', () => {
    expect(html(type, 'en')).toContain(`Version: ${LEGAL_VERSION} (V3.3)`)
    expect(html(type, 'en')).toContain(`Effective date: ${DATE_EN}`)
    expect(html(type, 'en')).not.toContain('{{')
  })
})

describe('正文版本号一致：四份正文与接口版本号相同（隐私政策附则）', () => {
  it('附则的生效日期', () => {
    expect(html('privacy', 'zh')).toContain(`本政策自${DATE_ZH}起生效`)
    expect(html('privacy', 'en')).toContain(`takes effect on ${DATE_EN}`)
  })
})

describe('正文版本号一致', () => {
  it('正文版本号一致：版本号晚于上一版', () => {
    expect(LEGAL_VERSION > '2026-12-28').toBe(true)
    expect(LEGAL_VERSION).toBe('2026-12-29')
  })
})

describe('载明账号里的界面语言', () => {
  it('账号信息里列出', () => {
    expect(html('privacy', 'zh')).toContain('您登录后在网页上选过的界面语言')
    expect(html('privacy', 'en')).toContain(
      'the interface language you chose on the web pages while logged in',
    )
  })

  it('主要变化里说明', () => {
    expect(html('privacy', 'zh')).toContain('换设备也用它')
    expect(html('privacy', 'en')).toContain('used on your other devices')
  })
})

describe.each(TYPES)('中英文结构一致（%s）', (type) => {
  it.each(['h1', 'p', 'tr', 'strong'])('结构数量相同：%s', (name) => {
    expect(count(html(type, 'zh'), name)).toBeGreaterThanOrEqual(
      name === 'tr' && type === 'terms' ? 0 : 1,
    )
    expect(count(html(type, 'en'), name)).toBe(count(html(type, 'zh'), name))
  })

  it('英文版没有中文字符', () => {
    expect(html(type, 'en').match(/[\p{Script=Han}\u3000-\u303f\uff00-\uffef]/gu)).toBeNull()
  })
})

describe.each(TYPES)('正文只用约定的标记（%s）', (type) => {
  it.each(['zh', 'en'] as const)('元素在清单内，没有脚本和链接属性：%s', (language) => {
    const found = tags(html(type, language))
    expect(found.length).toBeGreaterThan(0)
    expect(found.map((tag) => tag[1].toLowerCase()).filter((n) => !TAGS.includes(n))).toEqual([])
    // 去掉 lang 与 charset 后，标签里不应再剩任何内容
    const attributes = found
      .map((tag) => tag[2].replace(/\s(lang|charset)="[^"]*"/g, '').trim())
      .filter((rest) => rest !== '' && rest !== '/')
    expect(attributes).toEqual([])
  })
})
