import { describe, expect, it } from 'vitest'
import { parseLanguage } from '../../src/i18n/language'
import {
  currentLanguage,
  languageMiddleware,
  runWithLanguage,
} from '../../src/i18n/language-context'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function languageSeenBy(headers: Record<string, string>): string | undefined {
  let seen: string | undefined
  languageMiddleware({ headers } as never, {} as never, () => {
    seen = currentLanguage()
  })
  return seen
}

describe('parseLanguage', () => {
  it.each([
    ['zh', 'zh'],
    ['en', 'en'],
    ['zh-CN', 'zh'],
    ['en-US', 'en'],
    ['EN', 'en'],
    [' en ', 'en'],
    ['en-US,en;q=0.9', 'en'],
    ['zh-Hans-CN;q=0.8', 'zh'],
  ])('%j 解析为 %s', (header, expected) => {
    expect(parseLanguage(header)).toBe(expected)
  })

  it.each(['fr', 'fr-FR,en;q=0.5', '', '*', 'english'])('不支持的 %j 解析为 null', (header) => {
    expect(parseLanguage(header)).toBeNull()
  })

  it.each([undefined, null, 5, ['en']])('非字符串 %j 解析为 null', (header) => {
    expect(parseLanguage(header)).toBeNull()
  })
})

describe('currentLanguage', () => {
  it('没有请求上下文时是 zh', () => {
    expect(currentLanguage()).toBe('zh')
  })

  it('runWithLanguage 设定请求头语言', () => {
    expect(runWithLanguage('en', () => currentLanguage())).toBe('en')
  })

  it('异步调用链里保持不变', async () => {
    await runWithLanguage('en', async () => {
      await sleep(2)
      expect(currentLanguage()).toBe('en')
    })
  })

  it('并发请求互不影响', async () => {
    const [a, b] = await Promise.all([
      runWithLanguage('en', async () => {
        await sleep(8)
        return currentLanguage()
      }),
      runWithLanguage('zh', async () => {
        await sleep(1)
        return currentLanguage()
      }),
    ])
    expect([a, b]).toEqual(['en', 'zh'])
  })
})

describe('languageMiddleware', () => {
  it('把 Accept-Language 放进上下文再继续下一步', () => {
    expect(languageSeenBy({ 'accept-language': 'en-US' })).toBe('en')
  })

  it('请求头缺失时下一步里是 zh', () => {
    expect(languageSeenBy({})).toBe('zh')
  })
})
