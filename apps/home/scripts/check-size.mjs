// 首屏 JS 预算（arch.md §6）：只算 index.html 直接引用的脚本与 modulepreload，懒加载的块不计。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const LIMIT = 150 * 1024
const dist = process.argv[2] ?? join(import.meta.dirname, '../dist')
const html = readFileSync(join(dist, 'index.html'), 'utf8')

const files = [...html.matchAll(/<(?:script|link)\b[^>]*>/g)].flatMap(([tag]) => {
  const isScript = tag.startsWith('<script')
  if (!isScript && !/\brel="modulepreload"/.test(tag)) return []
  const url = tag.match(isScript ? /\bsrc="([^"]+)"/ : /\bhref="([^"]+)"/)?.[1]
  return url ? [url] : []
})

// 一个都没找到说明解析失效，不能当作 0 字节放行
if (files.length === 0) {
  console.error('index.html 里没有找到任何脚本')
  process.exit(1)
}

let total = 0
for (const file of files) {
  const size = gzipSync(readFileSync(join(dist, file))).length
  total += size
  console.log(`${file}  ${size} B (gzip)`)
}
console.log(`首屏 JS 合计 ${total} B，上限 ${LIMIT} B`)
if (total > LIMIT) {
  console.error(`首屏 JS 超出上限：${total} > ${LIMIT}`)
  process.exit(1)
}
