import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8')
const css = read('./account.module.css')

/** 类名写错或样式被删掉时 CSS Modules 不报错，页面只是悄悄没了样式 */
describe('账号页布局与可访问性 / 用到的样式类都有定义', () => {
  it.each([
    'AccountPage.tsx',
    'AccountPanel.tsx',
    'AccountSkeleton.tsx',
    'AgreementSection.tsx',
    'DeleteAccountPanel.tsx',
    'NicknameEditor.tsx',
    'ProfileCard.tsx',
    'SecuritySection.tsx',
    'SiteLinks.tsx',
  ])('%s', (file) => {
    const used = Array.from(read(`./${file}`).matchAll(/styles\.(\w+)/g), ([, name]) => name)
    const missing = used.filter((name) => !new RegExp(`\\.${name}(?![\\w-])`).test(css))
    expect(missing).toEqual([])
  })
})
