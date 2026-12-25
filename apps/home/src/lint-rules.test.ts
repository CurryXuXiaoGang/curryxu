// @vitest-environment node
import { resolve } from 'node:path'
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'
// 插件首次加载很慢：放在模块导入阶段，不让它算进第一个用例的超时
import '../eslint.config.mjs'

const ROOT = resolve(import.meta.dirname, '..')

async function ruleIds(code: string, file: string): Promise<string[]> {
  const eslint = new ESLint({ cwd: ROOT })
  const results = await eslint.lintText(code, { filePath: resolve(ROOT, file) })
  return results.flatMap((r) => r.messages.map((m) => m.ruleId ?? m.message))
}

describe('主页内容与入口：工程门禁（ESLint）', { timeout: 30_000 }, () => {
  const sample = [
    'export function Bad({ html }: { html: any }) {',
    "  void fetch('/x')",
    '  return <div dangerouslySetInnerHTML={{ __html: html }} />',
    '}',
    '',
  ].join('\n')

  it('组件里的 fetch、any、dangerouslySetInnerHTML 各报错一次', async () => {
    const ids = await ruleIds(sample, 'src/components/Bad.tsx')
    expect(ids.sort()).toEqual([
      '@typescript-eslint/no-explicit-any',
      'no-restricted-globals',
      'react/no-danger',
    ])
  })

  it('src/lib 下的 fetch 不报错', async () => {
    const code = "export async function ok() {\n  return fetch('/x')\n}\n"
    expect(await ruleIds(code, 'src/lib/ok.ts')).toEqual([])
  })

  it('window.fetch 与 globalThis.fetch 同样报错', async () => {
    const code =
      "export function bad() {\n  void window.fetch('/x')\n  void globalThis.fetch('/x')\n}\n"
    expect(await ruleIds(code, 'src/features/home/bad.ts')).toEqual([
      'no-restricted-properties',
      'no-restricted-properties',
    ])
  })
})
