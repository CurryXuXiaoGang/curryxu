// 秘书 App 和主页共用登录服务的协议正文，这里直接读那四个文件，确认主页能完整显示
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { sanitizeLegalHtml } from './sanitize'

const CONTENT_DIR = resolve(import.meta.dirname, '../../../../auth/src/legal/content')

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html').body
const text = (element: Element) => element.textContent?.replace(/\s/g, '')
const count = (element: Element, selector: string) => element.querySelectorAll(selector).length

describe.each([
  ['terms.zh.html', '用户协议', 0],
  ['terms.en.html', 'Terms of Service', 0],
  ['privacy.zh.html', '隐私政策', 4],
  ['privacy.en.html', 'Privacy Policy', 4],
])('主页显示协议正文 %s', (file, title, tables) => {
  const html = readFileSync(resolve(CONTENT_DIR, file), 'utf8')
  const source = parse(html)
  const shown = parse(sanitizeLegalHtml(html, title))

  it('只去掉开头与页面同名的标题，其余文字一字不少', () => {
    const heading = source.firstElementChild
    expect(heading?.tagName).toBe('H1')
    expect(heading?.textContent?.trim()).toBe(title)

    const expected = source.cloneNode(true) as HTMLElement
    expected.firstElementChild?.remove()
    expect(text(shown)).toBe(text(expected))
  })

  it('h1 降为 h2，结构元素个数不变', () => {
    expect(count(shown, 'h1')).toBe(0)
    expect(count(shown, 'h2')).toBe(count(source, 'h1') - 1 + count(source, 'h2'))
    for (const tag of ['table', 'tr', 'th', 'td', 'p', 'strong']) {
      expect(count(shown, tag), tag).toBe(count(source, tag))
    }
  })

  it('每张表格有自己的横向滚动容器', () => {
    const found = [...shown.querySelectorAll('table')]
    expect(found).toHaveLength(tables)
    for (const table of found) {
      expect(table.parentElement?.hasAttribute('data-table-scroll')).toBe(true)
    }
  })
})
