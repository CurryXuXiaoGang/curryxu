import { Marked, Tokenizer, type Token, type Tokens } from 'marked'
import { Fragment, isValidElement, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { textMatchesTarget } from './linkText'
import styles from './Markdown.module.css'

// GFM 把每个数据行补齐到表头的列数，几 KB 就能变出上百万个单元格，页面会卡死
export const MAX_CELLS = 2000
export const MAX_LENGTH = 50_000

// 改变文字方向的控制字符能让后面的文字（包括链接）倒着显示
const BIDI = /[\u202A-\u202E\u2066-\u2069]/g

// 浏览器排版连续的标点是超线性的（中文标点挤压、弯引号的字体回退），几万个能卡住好几秒。
// 正常正文没有两百个连着的标点；超过就隔一段给一个断点，一段段排版，文字不变
const LONG_RUN = /([^\p{L}\p{N} \t\n\u3000]{200})(?=[^\p{L}\p{N} \t\n\u3000])/gu

function breakable(text: string): ReactNode {
  const parts = text.split(LONG_RUN)
  if (parts.length === 1) return text
  // split 的结果里，偶数项是两段长串之间的内容，奇数项是切下来的 200 个
  return parts.map((part, i) => (
    <Fragment key={i}>
      {part}
      {i % 2 === 1 && <wbr />}
    </Fragment>
  ))
}

// CommonMark 按英文的空格分词判断 ** 能否开合，中文里「**说明：**正文」会原样露出星号。
// 做法同 markdown-cjk-friendly：星号一侧是标点、另一侧是中日韩文字时，也允许开合
const CJK = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]$/u
const CJK_FIRST = /^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u
const PUNCT = /^(?![*_~])[\p{P}\p{S}]$/u

// 只改 marked 用来找定界符的遮罩串，显示的文字不受影响。把标点当成普通字母，
// 这一串星号就两侧都能开合。换的是标点而不是汉字：「**注：**是**的」里一个字夹在两串星号之间
function maskPunctuation(masked: string): string {
  // 裸地址里的星号不处理
  const urls = Array.from(masked.matchAll(/https?:\/\/[!-~]*/g), (m) => [
    m.index,
    m.index + m[0].length,
  ])
  const chars = masked.split('')
  let url = 0
  for (const run of masked.matchAll(/\*+/g)) {
    const start = run.index
    const end = start + run[0].length
    while (url < urls.length && urls[url][1] <= start) url += 1
    if (url < urls.length && urls[url][0] <= start) continue
    // 取两个码元，增补平面的汉字和符号才是完整的
    const before = [...masked.slice(Math.max(0, start - 2), start)].at(-1) ?? ''
    const after = [...masked.slice(end, end + 2)][0] ?? ''
    if (PUNCT.test(before) && CJK_FIRST.test(after)) {
      chars.fill('a', start - before.length, start)
    } else if (CJK.test(before) && PUNCT.test(after)) {
      chars.fill('a', end, end + after.length)
    }
  }
  return chars.join('')
}

// 地址里成对的全角括号算作地址的一部分，落单的括号是句子的。
// 紧跟主机名的括号是说明文字，算进去会变成另一个域名
function addressEnd(raw: string): number {
  const path = /^[a-z]+:\/\/[^/?#]*[/?#]/i.exec(raw)
  const pathStart = path ? path.index + path[0].length : Infinity
  const open: number[] = []
  let end = 0
  for (; end < raw.length; end += 1) {
    if (raw[end] === '（') {
      if (end < pathStart) break
      open.push(end)
    } else if (raw[end] === '）') {
      if (open.pop() === undefined) break
    } else if (/[。，、；：！？【】「」『』《》“”‘’…\u3000]/.test(raw[end])) break
  }
  return open[0] ?? end
}

// 前面有奇数个反斜杠的竖线才是转义过的
const SEPARATOR = /(?<!(?<!\\)\\(?:\\\\)*)\|/

function cellsIn(row: string): number {
  const cells = row.trim().split(SEPARATOR)
  if (cells[0] === '') cells.shift()
  if (cells.at(-1) === '') cells.pop()
  return cells.length
}

// marked 为强调、删除线的每个开头记号向后扫一遍全文，记号一多是平方级，几万字能卡十几秒。
// 按整页累计扫过的字数设上限。五万字里每百字一处加粗约用一千两百万
const MAX_SCAN = 20_000_000
let scanLeft = 0

function scan(src: string): void {
  scanLeft -= src.length
  // 和 marked 自己栈溢出一样处理：整段按原文显示
  if (scanLeft < 0) throw new RangeError('too much to scan')
}

// 本次显示还能建多少单元格。切词是同步的，MarkdownSections 每次开始前重置
let cellsLeft = 0

// 独立实例：不改全局的 marked。默认选项仍在，GFM 表格照常
const markdown = new Marked({
  hooks: { emStrongMask: maskPunctuation },
  tokenizer: {
    // 开头的 ** 后面是标点时，marked 另外拿原文里的前一个字判断，遮罩管不到
    emStrong(src, masked, prevChar = '') {
      const opensBeforePunct = /^\*+(?!\*)[\p{P}\p{S}]/u.test(src) && CJK.test(prevChar)
      // 不是开头记号时 marked 马上返回，不算扫描
      if (this.rules.inline.emStrongLDelim.test(src)) scan(src)
      return Tokenizer.prototype.emStrong.call(this, src, masked, opensBeforePunct ? ' ' : prevChar)
    },
    del(src, masked, prevChar) {
      if (src.startsWith('~')) scan(src)
      return Tokenizer.prototype.del.call(this, src, masked, prevChar)
    },
    // 要在 marked 建出单元格之前拦住：光是切词就能用掉几百 MB
    table(src) {
      const cap = this.rules.block.table.exec(src)
      if (!cap) return undefined
      const rows = cap[3]?.trim() ? cap[3].replace(/\n[ \t]*$/, '').split('\n').length : 0
      const cells = cellsIn(cap[1]) * (rows + 1)
      if (cells > cellsLeft) {
        cellsLeft = 0
        // 不认识的类型按原文显示
        return { type: 'rawTable', raw: cap[0] } as unknown as Tokens.Table
      }
      const token = Tokenizer.prototype.table.call(this, src)
      if (token) cellsLeft -= cells
      return token
    },
    // GFM 只认空格作为裸地址的结尾，中文标点和它后面的话会一起进链接
    url(src) {
      const token = Tokenizer.prototype.url.call(this, src)
      if (!token) return token
      const end = addressEnd(token.raw)
      if (end === token.raw.length) return token
      const address = token.raw.slice(0, end)
      const text = { type: 'text' as const, raw: address, text: address }
      return { ...token, raw: address, text: address, href: address, tokens: [text] }
    },
  },
})

// marked 把实体原样留在文字里。一次只解一个实体，解析器碰不到任何标签
function decode(text: string): string {
  return text.replace(/&(?:#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z\d]*);/gi, (entity) => {
    const value = new DOMParser().parseFromString(entity, 'text/html').body.textContent ?? ''
    // HTML 会把 &copyx; 这类当成没写分号的 &copy 加 x;，按 Markdown 应原样保留
    return value === '' || (value !== ';' && value.endsWith(';')) ? entity : value
  })
}

// 返回解析后的完整地址：'https:login' 原样写进 href 会被浏览器当成站内相对地址
function httpsUrl(href: string): string | null {
  try {
    const url = new URL(decode(href))
    // 'https://good.com@evil.test/' 看上去像 good.com，实际去的是 evil.test
    if (url.username || url.password) return null
    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

function anchor(href: string, key: number, children: ReactNode): ReactNode {
  return (
    <a key={key} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

// 读者看到的字
function textOf(node: ReactNode): string {
  if (typeof node === 'string') return node
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (!isValidElement<{ children?: ReactNode }>(node)) return ''
  return node.type === 'br' ? ' ' : textOf(node.props.children)
}

// 文字里的网址和去向对不上时，文字不可点，能点的只有真正的主机名
function link(href: string, key: number, children: ReactNode): ReactNode {
  if (textMatchesTarget(textOf(children), href)) return anchor(href, key, children)
  return (
    <Fragment key={key}>
      {children}（{anchor(href, 0, new URL(href).hostname)}）
    </Fragment>
  )
}

function hasText(tokens: Token[]): boolean {
  return tokens.some((token) => {
    const t = token as Tokens.Generic
    return t.tokens ? hasText(t.tokens) : decode(t.text ?? '').trim() !== ''
  })
}

function withBreaks(text: string): ReactNode {
  // 写成实体的控制字符这时才变成字符（数字写法 marked 自己就解了）
  const shown = text.replace(BIDI, '')
  return shown.split('\n').map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {breakable(line)}
    </Fragment>
  ))
}

function asWritten(raw: string, key: number): ReactNode {
  return (
    <p key={key} className={styles.raw}>
      {breakable(raw.replace(/\n+$/, ''))}
    </p>
  )
}

// GFM 会丢掉比表头多出来的单元格
function losesCells(table: Tokens.Table): boolean {
  return table.raw
    .trimEnd()
    .split('\n')
    .slice(2)
    .some((row) => cellsIn(row) > table.header.length)
}

// 嵌套再深就排不下 320px，几百层还会让浏览器标签页崩溃
const MAX_DEPTH = 8

type Context = { label: string; wideTables: number }

function inline(tokens: Token[], depth: number, inLink = false): ReactNode[] {
  return tokens.map((token, key) => {
    const t = token as Tokens.Generic
    const nests = ['strong', 'em', 'del', 'link', 'image'].includes(t.type)
    if (nests && depth >= MAX_DEPTH) return <Fragment key={key}>{withBreaks(t.raw)}</Fragment>
    const children = () => inline(t.tokens ?? [], nests ? depth + 1 : depth, inLink)
    switch (t.type) {
      case 'text':
        if (t.tokens) return <Fragment key={key}>{children()}</Fragment>
        // escaped 表示位于 <pre>、<code> 等标签之间，连同标签一起按原样显示
        return <Fragment key={key}>{withBreaks(t.escaped ? t.text : decode(t.text))}</Fragment>
      case 'escape':
        return t.text
      case 'strong':
        return <strong key={key}>{children()}</strong>
      case 'em':
        return <em key={key}>{children()}</em>
      case 'del':
        // 单个 ~ 在中文里常表示范围（3~5 天），当删除线会吃掉它
        if (!t.raw.startsWith('~~')) return <Fragment key={key}>~{children()}~</Fragment>
        return <del key={key}>{children()}</del>
      case 'codespan':
        return <code key={key}>{breakable(t.text)}</code>
      case 'br':
        return <br key={key} />
      case 'image':
        return <Fragment key={key}>{children()}</Fragment>
      case 'link': {
        // 有定义时脚注写法会被认成链接，方括号随之丢失
        if (t.raw.startsWith('[^')) return t.raw
        const bare = t.raw === t.text
        const href = inLink ? null : httpsUrl(bare ? t.raw : t.href)
        if (bare && !inLink) return href ? link(href, key, t.raw) : t.raw
        if (!href) return <Fragment key={key}>{children()}</Fragment>
        const label = t.tokens ?? []
        // 没有文字的链接读屏软件读不出去向，也点不到
        return link(href, key, hasText(label) ? inline(label, depth + 1, true) : href)
      }
      default:
        return <Fragment key={key}>{withBreaks(t.raw)}</Fragment>
    }
  })
}

// 拆不开的长串会让窄表格自己横向滚动，这时键盘用户要能聚焦它；不滚动时不占 Tab 顺序
function NarrowTable({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [overflows, setOverflows] = useState(false)
  useLayoutEffect(() => {
    const box = ref.current!
    const measure = () => setOverflows(box.scrollWidth > box.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    observer.observe(box.firstElementChild!)
    return () => observer.disconnect()
  }, [])
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div ref={ref} className={styles.narrow} tabIndex={overflows ? 0 : undefined}>
      {children}
    </div>
  )
}

function table(token: Tokens.Table, key: number, context: Context, depth: number): ReactNode {
  if (losesCells(token)) return asWritten(token.raw, key)

  const cell = (Tag: 'th' | 'td', { tokens, align }: Tokens.TableCell, i: number) => (
    <Tag key={i} data-align={align ?? undefined}>
      {inline(tokens, depth)}
    </Tag>
  )
  const content = (
    <table>
      <thead>
        <tr>{token.header.map((c, i) => cell('th', c, i))}</tr>
      </thead>
      <tbody>
        {token.rows.map((row, r) => (
          <tr key={r}>{row.map((c, i) => cell('td', c, i))}</tr>
        ))}
      </tbody>
    </table>
  )

  // 单元格里有拆不开的长串时只让表格自己滚动，不撑宽页面
  if (token.header.length <= 3) {
    return <NarrowTable key={key}>{content}</NarrowTable>
  }
  context.wideTables += 1
  return (
    <div
      key={key}
      className={styles.wide}
      role="region"
      aria-label={`${context.label}表格 ${context.wideTables}`}
      // 横向滚动的区域要能用键盘聚焦，否则键盘用户看不到右侧的列
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
    >
      {content}
    </div>
  )
}

function blocks(tokens: Token[], context: Context, depth = 0): ReactNode[] {
  return tokens.map((token, key) => {
    const t = token as Tokens.Generic
    if ((t.type === 'list' || t.type === 'blockquote') && depth >= MAX_DEPTH) {
      return asWritten(t.raw, key)
    }
    switch (t.type) {
      case 'space':
        return null
      case 'heading': {
        // 页面只有一个 h1，部分标题是 h2
        const Tag = t.depth <= 3 ? 'h3' : 'h4'
        return <Tag key={key}>{inline(t.tokens ?? [], depth)}</Tag>
      }
      case 'paragraph':
        return <p key={key}>{inline(t.tokens ?? [], depth)}</p>
      // 紧凑列表项里的文字，外面不套段落
      case 'text':
      case 'checkbox':
        return <Fragment key={key}>{inline([t], depth)}</Fragment>
      case 'list': {
        const { ordered, start, items } = t as Tokens.List
        const Tag = ordered ? 'ol' : 'ul'
        return (
          <Tag key={key} start={ordered && start !== 1 ? Number(start) : undefined}>
            {items.map((item, i) => (
              <li key={i}>{blocks(item.tokens, context, depth + 1)}</li>
            ))}
          </Tag>
        )
      }
      case 'blockquote':
        return <blockquote key={key}>{blocks(t.tokens ?? [], context, depth + 1)}</blockquote>
      case 'table':
        return table(t as Tokens.Table, key, context, depth)
      case 'hr':
        return <hr key={key} />
      case 'code': {
        // 首行里语言名之外的文字是作者写的话，不能丢
        const extra = (t.lang ?? '').replace(/^[\w+#.-]+(?=\s|$)/, '').trim()
        return (
          <Fragment key={key}>
            {extra && asWritten(extra, 0)}
            {/* 长代码行横向滚动，同样要能用键盘聚焦 */}
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
            <pre tabIndex={0}>
              <code>{breakable(t.text)}</code>
            </pre>
          </Fragment>
        )
      }
      default:
        return asWritten(t.raw, key)
    }
  })
}

function render(source: string, label: string): ReactNode {
  const shown = source.replace(BIDI, '')
  if (shown.length > MAX_LENGTH) return asWritten(shown, 0)
  try {
    // 不传选项：传了会整个替换默认值，GFM 表格随之失效
    return blocks(markdown.lexer(shown), { label, wideTables: 0 })
  } catch (error) {
    // 上面的层数上限管不到切词：marked 按嵌套层数递归，过深时它自己就栈溢出
    if (!(error instanceof RangeError)) throw error
    return asWritten(shown, 0)
  }
}

// label：一页里有多个 Markdown 时，用它让表格区域名不重复
type Section = { source: string; label?: string }

// 一页的几段正文一起显示：单元格上限按整页合计
export function MarkdownSections({
  sections,
  children,
}: {
  sections: Section[]
  children: (bodies: ReactNode[]) => ReactNode
}): ReactNode {
  cellsLeft = MAX_CELLS
  scanLeft = MAX_SCAN
  return children(
    sections.map(({ source, label = '' }, i) => (
      <div key={i} className={styles.root}>
        {render(source, label)}
      </div>
    )),
  )
}

export function Markdown({ source, label }: Section): ReactNode {
  return <MarkdownSections sections={[{ source, label }]}>{(bodies) => bodies}</MarkdownSections>
}
