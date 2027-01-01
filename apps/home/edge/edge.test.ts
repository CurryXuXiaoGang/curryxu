// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { routes } from '../src/app/routes'
import { loadDailyRequest, loadPages, loadViewerRequest, type ViewerResponse } from './load'

const read = (path: string) => readFileSync(join(import.meta.dirname, '..', path), 'utf8')

const PATHS = [
  '/',
  '/news',
  '/download',
  '/login',
  '/register',
  '/forgot-password',
  '/account',
  '/admin',
  '/legal/terms',
  '/legal/privacy',
]

function run(uri: string, acceptLanguage?: string) {
  const headers: Record<string, { value: string }> = {}
  if (acceptLanguage !== undefined) headers['accept-language'] = { value: acceptLanguage }
  return loadViewerRequest()({ request: { method: 'GET', uri, headers } })
}

function notFound(uri: string, acceptLanguage?: string): ViewerResponse {
  const result = run(uri, acceptLanguage)
  if (!('statusCode' in result)) throw new Error(`${uri} 没有返回响应`)
  return result
}

describe('地址可直接打开', () => {
  it.each([...PATHS, ...PATHS.slice(1).map((p) => `${p}/`)])('页面路径改写：%s', (uri) => {
    expect(run(uri)).toMatchObject({ uri: '/index.html' })
    expect(run(uri)).not.toHaveProperty('statusCode')
  })

  it.each(['/assets/a-1b2c.js', '/404.css'])('静态文件放行：%s', (uri) => {
    expect(run(uri)).toMatchObject({ uri })
    expect(run(uri)).not.toHaveProperty('statusCode')
  })

  it.each([
    ['zh-CN', 'zh-CN', '页面不存在'],
    ['缺省', undefined, '页面不存在'],
    ['en-US', 'en-US', 'Page not found'],
    ['英文优先', 'en-US,zh;q=0.9', 'Page not found'],
  ])('未知地址 404：%s', (_, language, text) => {
    const response = notFound('/no-such-page', language)
    expect(response.statusCode).toBe(404)
    expect(response.headers['content-type'].value).toBe('text/html; charset=utf-8')
    expect(response.body.data).toContain(text)
    expect(response.body.data).toContain('href="/"')
    expect(response.body.data).toContain('href="/404.css"')
  })

  // 直接放行会以 200 返回一个路由表里没有的地址
  it.each(['/index.html', '/index.html/'])('直接请求 %s 是不存在的地址', (uri) => {
    const response = notFound(uri)
    expect(response.statusCode).toBe(404)
    expect(response.body.data).toContain('页面不存在')
  })

  it('404 响应带安全头', () => {
    const expected: Record<string, string> = JSON.parse(read('edge/headers.json'))
    expect(expected).toEqual({
      'Content-Security-Policy':
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self' https://blog.curryxu.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
      'Strict-Transport-Security': 'max-age=31536000',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    })
    const headers = notFound('/no-such-page').headers
    expect(headers).toEqual({
      'content-type': headers['content-type'],
      ...Object.fromEntries(
        Object.entries(expected).map(([name, value]) => [name.toLowerCase(), { value }]),
      ),
    })
  })

  it('改写函数与路由表一致', () => {
    expect([...loadPages()].sort()).toEqual(routes.map((r) => r.path).sort())
  })
})

describe('向博客取文章：安全策略只多放行博客一个来源', () => {
  const ALLOWED = "connect-src 'self' https://blog.curryxu.com"

  /** 主页的几份策略：静态页响应头、边缘生成的 404、模板里的两处 */
  function policies() {
    const headers: Record<string, string> = JSON.parse(read('edge/headers.json'))
    const template = read('../../infra/cfn/edge.yaml')
      // 响应头策略那一处是折行写的
      .replace(/\n\s+(?=base-uri)/g, ' ')
    return {
      headers: [headers['Content-Security-Policy']],
      notFound: [notFound('/no-such-page').headers['content-security-policy'].value],
      // 早报数据的策略是 sandbox，没有 connect-src
      template: template.match(/default-src 'none'; script-src[^"\n]*object-src 'none'/g) ?? [],
    }
  }

  it('四处逐字相同，connect-src 只有本站和博客', () => {
    const { headers, notFound: generated, template } = policies()
    expect(template).toHaveLength(2)
    const all = [...headers, ...generated, ...template]
    expect(new Set(all).size).toBe(1)
    expect(all[0].split('; ')).toContain(ALLOWED)
    expect(all[0].match(/https?:[^ ;]*/g)).toEqual(['https://blog.curryxu.com'])
  })

  it('模板里没有别处写着 connect-src', () => {
    expect(read('../../infra/cfn/edge.yaml').match(/connect-src/g)).toHaveLength(2)
  })
})

describe('外观与小屏可访问', () => {
  // 取 selector 规则里 property 的颜色值
  function color(css: string, selector: string, property: string) {
    const rule = css.match(new RegExp(`(?:^|\\n)\\s*${selector}\\s*\\{([^}]*)\\}`))?.[1]
    const value = rule?.match(new RegExp(`(?:^|;|\\n)\\s*${property}:[^;#]*(#[0-9a-fA-F]{6})`))
    if (!value) throw new Error(`找不到 ${selector} 的 ${property}`)
    return value[1].toLowerCase()
  }

  const [lightCss, darkCss] = read('public/404.css').split('@media (prefers-color-scheme: dark)')
  const [lightTokens, darkTokens] = read('src/styles/tokens.css').split(
    '@media (prefers-color-scheme: dark)',
  )

  it.each([
    ['浅色', lightCss, lightTokens, '#f7f8f8'],
    ['深色', darkCss, darkTokens, '#0f1011'],
  ])('404.css 颜色与令牌一致：%s', (_, css, tokens, background) => {
    const token = (name: string) => color(tokens, ':root', name)
    expect(color(css, 'body', 'background-color')).toBe(token('--bg'))
    expect(token('--bg')).toBe(background)
    expect(color(css, 'body', 'color')).toBe(token('--fg'))
    expect(color(css, 'a', 'color')).toBe(token('--accent-text'))
    expect(color(css, 'a:focus-visible', 'outline-color')).toBe(token('--accent'))
  })
})

describe('早报数据不可当网页打开', () => {
  const CSP = "default-src 'none'; sandbox; frame-ancestors 'none'"
  const daily = (uri: string) =>
    loadDailyRequest()({ request: { method: 'GET', uri, headers: {} } })

  it.each(['/daily/index.json', '/daily/2026-12-27.json'])(
    '日期列表与日文件原样放行：%s',
    (uri) => {
      expect(daily(uri)).toEqual({ method: 'GET', uri, headers: {} })
    },
  )

  it.each([
    '/daily/x.html',
    '/daily/x.js',
    '/daily/a/index.json',
    '/daily/2026-1-1.json',
    '/daily/index.json/',
    '/daily/%2e%2e/config/config.json',
    '/daily/..%2fnews-data%2fa.json',
    '/daily/index%2ejson',
    '/daily/',
  ])('其他文件名 404：%s', (uri) => {
    expect(daily(uri)).toMatchObject({
      statusCode: 404,
      headers: {
        'content-type': { value: 'text/plain; charset=utf-8' },
        'x-content-type-options': { value: 'nosniff' },
        'content-security-policy': { value: CSP },
      },
    })
  })

  it('响应头把数据锁成只能下载', () => {
    expect(JSON.parse(read('edge/daily-headers.json'))).toEqual({
      'Content-Security-Policy': CSP,
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'attachment',
      'Strict-Transport-Security': 'max-age=31536000',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    })
  })
})
