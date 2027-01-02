import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ADMIN = join(import.meta.dirname, '../features/admin')

const components = readdirSync(ADMIN, { recursive: true, encoding: 'utf8' })
  .filter((name) => name.endsWith('.tsx') && !name.endsWith('.test.tsx'))
  .map((name) => join(ADMIN, name))

describe('后台和图表的组件用到的类名，对应的样式表里都有', () => {
  // 类型检查查不出拼错或删掉的类名，页面上只是悄悄没了样子
  it.each(components.map((file) => [relative(ADMIN, file), file]))('%s', (_name, file) => {
    const source = readFileSync(file, 'utf8')
    // 查类名时去掉 import 行：路径里的 form.module.css 不是类名
    const code = source.replace(/^import .*$/gm, '')
    const missing: string[] = []
    for (const [, local, path] of source.matchAll(/import (\w+) from '([^']+\.module\.css)'/g)) {
      const css = readFileSync(join(dirname(file), path), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      const defined = new Set([...css.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((match) => match[1]))
      for (const [, name] of code.matchAll(new RegExp(`\\b${local}\\.(\\w+)`, 'g'))) {
        if (!defined.has(name)) missing.push(`${path} .${name}`)
      }
    }
    expect(missing).toEqual([])
  })
})
