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
    expect(html(type, 'zh')).toContain(`版本号：${LEGAL_VERSION}（V3.14）`)
    expect(html(type, 'zh')).toContain(`生效日期：${DATE_ZH}`)
    expect(html(type, 'zh')).not.toContain('{{')
  })

  it('英文正文载明版本号和生效日期', () => {
    expect(html(type, 'en')).toContain(`Version: ${LEGAL_VERSION} (V3.14)`)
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
    expect(LEGAL_VERSION > '2027-01-02').toBe(true)
    expect(LEGAL_VERSION).toBe('2027-01-03')
  })

  it('正文版本号一致：历史版本列出上一版', () => {
    expect(html('privacy', 'zh')).toContain('2026年12月31日生效的V3.5')
    expect(html('privacy', 'en')).toContain('V3.5 effective December 31, 2026')
    expect(html('privacy', 'zh')).toContain('2026年12月31日生效的V3.6')
    expect(html('privacy', 'en')).toContain('V3.6 effective December 31, 2026')
    expect(html('privacy', 'zh')).toContain('2026年12月31日生效的V3.7')
    expect(html('privacy', 'en')).toContain('V3.7 effective December 31, 2026')
    expect(html('privacy', 'zh')).toContain('2026年12月31日生效的V3.8')
    expect(html('privacy', 'en')).toContain('V3.8 effective December 31, 2026')
    expect(html('privacy', 'zh')).toContain('2027年1月1日生效的V3.9')
    expect(html('privacy', 'en')).toContain('V3.9 effective January 1, 2027')
    expect(html('privacy', 'zh')).toContain('2027年1月1日生效的V3.10')
    expect(html('privacy', 'en')).toContain('V3.10 effective January 1, 2027')
    expect(html('privacy', 'zh')).toContain('2027年1月1日生效的V3.11')
    expect(html('privacy', 'en')).toContain('V3.11 effective January 1, 2027')
    expect(html('privacy', 'zh')).toContain('2027年1月1日生效的V3.12')
    expect(html('privacy', 'en')).toContain('V3.12 effective January 1, 2027')
    expect(html('privacy', 'zh')).toContain('2027年1月2日生效的V3.13')
    expect(html('privacy', 'en')).toContain('V3.13 effective January 2, 2027')
  })
})

// 按段首找段落：同样的字句出现在别的段落不算数
const part = (language: 'zh' | 'en', start: string) => {
  const found = [...html('privacy', language).matchAll(/<p>([\s\S]*?)<\/p>/g)]
    .map((m) => m[1].replace(/<[^>]*>/g, ''))
    .filter((p) => p.startsWith(start))
  expect(found, start).toHaveLength(1)
  return found[0]
}

describe('载明账号语言的保存和共用', () => {
  it('账号信息里列出', () => {
    expect(part('zh', '（一）账号和登录信息')).toContain('您登录后选过的界面语言和它的更新计数')
    expect(part('en', '(1) Account and login information')).toContain(
      'the interface language you chose while logged in and its update counter',
    )
  })

  it('共用范围和起始时间', () => {
    expect(part('zh', '（一）账号和登录信息')).toContain('从博客和我的秘书支持共用时起')
    expect(part('zh', '（三）我的秘书的设置信息')).toContain('与账号是同一个语言')
    expect(part('en', '(1) Account and login information')).toContain(
      'once the blog and mysecretary support sharing it',
    )
    expect(part('en', '(3) mysecretary settings')).toContain(
      'once sharing is supported, the same one as on your account',
    )
  })

  it.each([
    [
      'zh',
      [
        ['退出登录时', '退出登录后仍保留'],
        ['（八）日志和网络信息', '不含昵称和语言的内容'],
        ['（一）提供服务', '按您选的语言显示界面和回复您'],
      ],
    ],
    [
      'en',
      [
        ['Both cookies are cleared', 'keep it there after you log out'],
        ['(8) Logs and network information', 'not the nickname or the language itself'],
        ['(1) Providing the service', 'replying to you in the language you chose'],
      ],
    ],
  ] as const)('设备、日志和发给对话服务的内容：%s', (language, items) => {
    for (const [start, expected] of items) expect(part(language, start)).toContain(expected)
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
