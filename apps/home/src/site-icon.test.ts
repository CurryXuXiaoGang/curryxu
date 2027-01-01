// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const ROOT = join(import.meta.dirname, '..')

describe('网站图标：构建产物', () => {
  let dist = ''
  let links: { rel: string; href: string }[] = []

  beforeAll(() => {
    dist = mkdtempSync(join(tmpdir(), 'home-icon-'))
    execFileSync('pnpm', ['exec', 'vite', 'build', '--outDir', dist, '--emptyOutDir'], {
      cwd: ROOT,
      // 测试进程的 NODE_ENV=test 会让构建结果和线上不同
      env: { ...process.env, NODE_ENV: 'production' },
      stdio: 'pipe',
    })
    const html = readFileSync(join(dist, 'index.html'), 'utf8')
    links = [...html.matchAll(/<link\b[^>]*>/g)]
      .map(([tag]) => ({
        rel: tag.match(/\brel="([^"]*)"/)?.[1] ?? '',
        href: tag.match(/\bhref="([^"]*)"/)?.[1] ?? '',
      }))
      .filter((link) => link.rel.includes('icon'))
  }, 60_000)

  afterAll(() => rmSync(dist, { recursive: true, force: true }))

  test('页面声明的图标能取到：声明的文件都在构建结果里', () => {
    expect(links.map((link) => link.rel)).toEqual(['icon', 'icon', 'apple-touch-icon'])
    for (const { href } of links) expect(existsSync(join(dist, href)), href).toBe(true)
  })

  test('换图后拿到新图：固定地址只有 ico，其余带内容哈希', () => {
    expect(links.map((link) => link.href)).toEqual([
      '/favicon.ico',
      expect.stringMatching(/^\/assets\/favicon-[\w-]{8}\.svg$/),
      expect.stringMatching(/^\/assets\/apple-touch-icon-[\w-]{8}\.png$/),
    ])
  })

  test('固定地址的图标：favicon.ico 含 16、32、48 三个尺寸', () => {
    const ico = readFileSync(join(dist, 'favicon.ico'))
    const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
      const entry = 6 + i * 16
      return [ico.readUInt8(entry), ico.readUInt8(entry + 1)]
    })
    expect(sizes).toEqual([
      [16, 16],
      [32, 32],
      [48, 48],
    ])
  })

  test('网站图标：主屏幕图是 180×180，没有透明角', () => {
    const href = links.find((link) => link.rel === 'apple-touch-icon')?.href ?? ''
    const png = readFileSync(join(dist, href))
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180])
    // 颜色类型 2 是 RGB；再没有 tRNS 块就不可能有透明像素
    expect(png.readUInt8(25)).toBe(2)
    expect(png.includes('tRNS')).toBe(false)
  })

  test('网站图标：根目录也有主屏幕图，和页面声明的那份逐字节相同', () => {
    // 边缘的 404 页什么都不声明，iPhone 会按固定地址到根目录找
    const href = links.find((link) => link.rel === 'apple-touch-icon')?.href ?? ''
    const root = readFileSync(join(dist, 'apple-touch-icon.png'))
    expect(root.equals(readFileSync(join(dist, href)))).toBe(true)
  })
})
