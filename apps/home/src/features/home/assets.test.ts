import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const APP = join(import.meta.dirname, '../../..')
const photo = () => readFileSync(join(import.meta.dirname, 'portrait.jpg'))

/** JPEG 图像数据之前的各段标记 */
function segments(jpg: Buffer) {
  const found: { marker: number; at: number }[] = []
  for (let at = 2; at + 4 <= jpg.length && jpg[at] === 0xff; at += 2 + jpg.readUInt16BE(at + 2)) {
    found.push({ marker: jpg[at + 1], at })
    if (jpg[at + 1] === 0xda) break
  }
  return found
}

function size(file: Buffer): [number, number] | undefined {
  if (file.toString('latin1', 1, 4) === 'PNG') {
    return [file.readUInt32BE(16), file.readUInt32BE(20)]
  }
  // SOF0–SOF15，不含 DHT(C4)、JPG(C8)、DAC(CC)
  const sof = segments(file).find(
    ({ marker }) => marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker),
  )
  return sof && [file.readUInt16BE(sof.at + 7), file.readUInt16BE(sof.at + 5)]
}

describe('照片不带元数据', () => {
  it('照片不带元数据 / 检查发布的照片', () => {
    const jpg = photo()
    expect(size(jpg)).toEqual([624, 624])
    expect(jpg.length).toBeLessThanOrEqual(102400)
    expect(jpg.includes('Exif\0\0')).toBe(false)
    expect(jpg.includes('http://ns.adobe.com/')).toBe(false)
    // 只留 APP0（JFIF）：EXIF、XMP、ICC、IPTC 与注释段都不带
    const markers = segments(jpg).map(({ marker }) => marker)
    expect(markers).toContain(0xda)
    expect(markers.filter((m) => (m >= 0xe1 && m <= 0xef) || m === 0xfe)).toEqual([])
  })

  it('照片不带元数据 / 原图不公开', () => {
    const images = ['src', 'public'].flatMap((dir) =>
      readdirSync(join(APP, dir), { recursive: true, encoding: 'utf8' })
        .filter((name) => /\.(jpe?g|png)$/i.test(name))
        .map((name) => join(APP, dir, name)),
    )
    expect(images.length).toBeGreaterThan(0)
    for (const image of images) {
      const dimensions = size(readFileSync(image))
      expect(dimensions, image).toBeDefined()
      expect(dimensions, image).not.toEqual([1079, 1489])
    }
  })
})
