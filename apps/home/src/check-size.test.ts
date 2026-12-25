// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const SCRIPT = resolve(import.meta.dirname, '../scripts/check-size.mjs')
const dirs: string[] = []

function run(entryBytes: number, preloadBytes: number) {
  const dist = mkdtempSync(join(tmpdir(), 'check-size-'))
  dirs.push(dist)
  mkdirSync(join(dist, 'assets'))
  // 随机字节压不动，gzip 后大小约等于原大小
  writeFileSync(join(dist, 'assets/index.js'), randomBytes(entryBytes))
  writeFileSync(join(dist, 'assets/vendor.js'), randomBytes(preloadBytes))
  writeFileSync(join(dist, 'assets/lazy.js'), randomBytes(200_000))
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
