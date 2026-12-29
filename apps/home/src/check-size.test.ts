// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const SCRIPT = resolve(import.meta.dirname, '../scripts/check-size.mjs')
const dirs: string[] = []

interface News {
  newsBytes?: number
  deepBytes?: number
  chunks?: string[]
  imports?: string
}

function run(
  entryBytes: number,
  preloadBytes: number,
  {
    newsBytes = 1_000,
    deepBytes = 1_000,
    chunks = ['daily-news-x.js'],
    imports = 'import"./shared.js";',
  }: News = {},
) {
  const dist = mkdtempSync(join(tmpdir(), 'check-size-'))
  dirs.push(dist)
  mkdirSync(join(dist, 'assets'))
  // 随机字节压不动，gzip 后大小约等于原大小
  writeFileSync(join(dist, 'assets/index.js'), randomBytes(entryBytes))
  writeFileSync(join(dist, 'assets/vendor.js'), randomBytes(preloadBytes))
  writeFileSync(join(dist, 'assets/lazy.js'), randomBytes(200_000))
  const chunk = (name: string, code: string, bytes: number) =>
    writeFileSync(
      join(dist, 'assets', name),
      Buffer.concat([Buffer.from(`${code}\n`), randomBytes(bytes)]),
    )
  for (const name of chunks) {
    chunk(name, `${imports}import("./lazy.js");`, newsBytes)
  }
  // shared 再引用 deep 和已计过的入口：要递归且去重
  chunk('shared.js', 'export{a}from"./deep.js";import{b}from"./index.js";', 1_000)
  chunk('deep.js', '', deepBytes)
  writeFileSync(
    join(dist, 'index.html'),
    '<script type="module" crossorigin src="/assets/index.js"></script>\n' +
      '<link rel="modulepreload" crossorigin href="/assets/vendor.js">\n' +
      '<link rel="stylesheet" crossorigin href="/assets/index.css">\n',
  )
  return spawnSync(process.execPath, [SCRIPT, dist], { encoding: 'utf8' })
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('主页内容与入口：首屏 JS 体积门禁', () => {
  it('入口与 modulepreload 合计在 150 KB 内时通过，懒加载的块不计', () => {
    const result = run(70_000, 70_000)
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('/assets/vendor.js')
    expect(result.stdout).not.toContain('lazy.js')
  })

  it('合计超过 153600 字节时退出码 1 并列出各文件大小', () => {
    const result = run(80_000, 80_000)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('153600')
    expect(result.stdout).toContain('/assets/index.js')
    expect(result.stdout).toContain('/assets/vendor.js')
  })
})

describe('早报内容与版式：/news 首屏 JS 体积门禁', () => {
  const total = (stdout: string, label: string) =>
    Number(new RegExp(`^${label} (\\d+) B`, 'm').exec(stdout)?.[1])

  it('分别输出两处合计：/news 加上懒加载块及其静态引用，不计动态引用', () => {
    const result = run(50_000, 30_000, { newsBytes: 20_000, deepBytes: 10_000 })
    expect(result.status).toBe(0)
    const home = total(result.stdout, '首屏 JS 合计')
    const news = total(result.stdout, '/news 首屏 JS 合计')
    // 块 20k + shared 1k + deep 10k；入口只算一次，lazy（200k）不算
    expect(news - home).toBeGreaterThan(31_000)
    expect(news - home).toBeLessThan(32_000)
    expect(result.stdout).toContain('/assets/deep.js')
    expect(result.stdout).not.toContain('lazy.js')
  })

  it('入口在限内、加上懒加载块超限时退出码 1', () => {
    const result = run(70_000, 70_000, { newsBytes: 20_000 })
    expect(result.status).toBe(1)
    expect(total(result.stdout, '首屏 JS 合计')).toBeLessThan(153_600)
    expect(result.stderr).toContain('/news')
    expect(result.stderr).toContain('153600')
  })

  it.each([
    ['找不到 daily-news 块', { chunks: [] }],
    ['daily-news 块多于一个', { chunks: ['daily-news-x.js', 'daily-news-y.js'] }],
    ['块里解析不出任何静态引用', { imports: '' }],
    ['引用的文件不存在', { imports: 'import"./gone.js";' }],
  ])('%s时退出码 1', (_, news: News) => {
    const result = run(1_000, 1_000, news)
    expect(result.status).toBe(1)
    expect(result.stderr).toMatch(/daily-news|gone\.js/)
  })
})
