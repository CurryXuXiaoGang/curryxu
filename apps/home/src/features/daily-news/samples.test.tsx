import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Markdown } from './Markdown'

// 样本是真实早报，只放在本机，仓库里没有
const dir = process.env.AIDAILY_SAMPLES

afterEach(cleanup)

function sections(file: string): string[] {
  const body = file.replace(/^---\n[\s\S]*?\n---\n/, '')
  return Array.from(
    body.matchAll(/<!-- SECTION:(\w+) BEGIN -->([\s\S]*?)<!-- SECTION:\1 END -->/g),
    (m) => m[2],
  )
}

// 这些部分本来就不显示成文字
function visibleWords(markdown: string): string[] {
  const text = markdown
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\]\([^)\s]*\)/g, ']')
    .replace(/^[ \t>]*\d+[.)][ \t]/gm, '')
    .replace(/^([ \t>]*(?:```|~~~))[ \t]*[A-Za-z0-9+#.-]+(?=\s|$)/gm, '$1')
  return text.match(/[\p{L}\p{N}]+/gu) ?? []
}

describe('早报按不可信内容显示', () => {
  it.skipIf(!dir)('没见过的写法与宽表格：样本早报全文不丢字', () => {
    const names = readdirSync(dir!).filter((name) => name.endsWith('.md'))
    expect(names.length).toBeGreaterThan(0)
    for (const name of names) {
      const parts = sections(readFileSync(join(dir!, name), 'utf-8'))
      expect(parts.length, name).toBeGreaterThan(0)
      for (const part of parts) {
        const shown = render(<Markdown source={part} />).container.textContent ?? ''
        expect(
          visibleWords(part).filter((word) => !shown.includes(word)),
          name,
        ).toEqual([])
        cleanup()
      }
    }
  })
})
