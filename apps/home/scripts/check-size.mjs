// 首屏 JS 预算（arch.md §6），两处合计各自不超限：
// 主页算 index.html 直接引用的脚本与 modulepreload；
// /news 再加上懒加载的 daily-news 块及其静态引用。其余懒加载的块不计。
import { readdirSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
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

function fail(message) {
  console.error(message)
  process.exit(1)
}

// 打包产物里的静态引用：import{a}from"./x.js"、import"./x.js"、export{a}from"./x.js"。
// 动态 import("./x.js") 引号前是括号，不匹配。
function staticImports(url) {
  const code = readFileSync(join(dist, url), 'utf8')
  return [...code.matchAll(/\b(?:from|import)\s*["'](\.{1,2}\/[^"']+\.js)["']/g)].map(([, spec]) =>
    posix.join(posix.dirname(url), spec),
  )
}

const chunks = readdirSync(join(dist, 'assets')).filter((name) => /^daily-news-.*\.js$/.test(name))
// 找不到或不止一个都说明分块方式变了，算下去只会少算或算错
if (chunks.length !== 1) {
  fail(`assets 里应当正好有一个 daily-news-*.js，实际 ${chunks.length} 个 ${chunks.join(' ')}`)
}
const newsChunk = `/assets/${chunks[0]}`
// 页面组件至少要引用运行时所在的块；一个都没解析出来说明解析失效
if (staticImports(newsChunk).length === 0) fail(`${newsChunk} 里没有解析出任何静态引用`)

// Set 边遍历边追加：递归引用自动去重
const newsFiles = new Set([...files, newsChunk])
for (const url of newsFiles) {
  for (const imported of staticImports(url)) newsFiles.add(imported)
}

const sizes = new Map(
  [...newsFiles].map((url) => [url, gzipSync(readFileSync(join(dist, url))).length]),
)
for (const [url, size] of sizes) console.log(`${url}  ${size} B (gzip)`)

const totals = [
  ['首屏 JS', files],
  ['/news 首屏 JS', [...newsFiles]],
]
for (const [label, urls] of totals) {
  const total = urls.reduce((sum, url) => sum + sizes.get(url), 0)
  console.log(`${label} 合计 ${total} B，上限 ${LIMIT} B`)
  if (total > LIMIT) {
    console.error(`${label} 超出上限：${total} > ${LIMIT}`)
    process.exitCode = 1
  }
}
