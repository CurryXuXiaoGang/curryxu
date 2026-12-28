import { describe, expect, it } from 'vitest'
import { qrPath } from './qr'

/** 把路径还原成深色格子，写成「行,列」 */
function darkCells(path: string) {
  const cells = new Set<string>()
  for (const [, x, y, width] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    for (let i = 0; i < Number(width); i++) cells.add(`${y},${Number(x) + i}`)
  }
  return cells
}

const FINDER = ['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111']

describe('账号页开启两步验证 / 二维码在浏览器内生成', () => {
  it('四周留 4 格空白，三个角是定位图案', async () => {
    const { size, path } = await qrPath(`otpauth://totp/a?secret=${'A'.repeat(32)}`)
    const cells = darkCells(path)
    const at = (row: number, column: number) => (cells.has(`${row},${column}`) ? '1' : '0')
    expect((size - 8 - 17) % 4).toBe(0)
    for (const cell of cells) {
      for (const n of cell.split(',').map(Number)) {
        expect(n).toBeGreaterThanOrEqual(4)
        expect(n).toBeLessThan(size - 4)
      }
    }
    for (const [top, left] of [
      [4, 4],
      [4, size - 11],
      [size - 11, 4],
    ]) {
      const corner = FINDER.map((_, r) => FINDER.map((__, c) => at(top + r, left + c)).join(''))
      expect(corner).toEqual(FINDER)
    }
  })

  it('内容不同，图案不同', async () => {
    expect((await qrPath('a')).path).not.toBe((await qrPath('b')).path)
  })
})
