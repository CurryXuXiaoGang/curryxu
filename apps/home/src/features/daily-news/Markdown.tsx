import { Marked, Tokenizer, type Token, type Tokens } from 'marked'
import { Fragment, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import styles from './Markdown.module.css'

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

// 独立实例：不改全局的 marked。默认选项仍在，GFM 表格照常
const markdown = new Marked({
  hooks: { emStrongMask: maskPunctuation },
  tokenizer: {
    // 开头的 ** 后面是标点时，marked 另外拿原文里的前一个字判断，遮罩管不到
    emStrong(src, masked, prevChar = '') {
      const opensBeforePunct = /^\*+(?!\*)[\p{P}\p{S}]/u.test(src) && CJK.test(prevChar)
      return Tokenizer.prototype.emStrong.call(this, src, masked, opensBeforePunct ? ' ' : prevChar)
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

// 地址里成对的全角括号算作地址的一部分，落单的括号是句子的。
// 紧跟主机名的括号是说明文字，算进去会变成另一个域名
function addressEnd(raw: string): number {
  const open: number[] = []
  let end = 0
  for (; end < raw.length; end += 1) {
    if (raw[end] === '（') {
      if (!/:\/\/[^/?#]*[/?#]/.test(raw.slice(0, end))) break
      open.push(end)
    } else if (raw[end] === '）') {
      if (open.pop() === undefined) break
    } else if (/[。，、；：！？【】「」『』《》“”‘’…\u3000]/.test(raw[end])) break
  }
  return open[0] ?? end
}

// GFM 只认空格作为裸地址的结尾，中文标点和它后面的话会一起进链接
function bareLink(raw: string, key: number, depth: number): ReactNode {
  const end = addressEnd(raw)
  const address = raw.slice(0, end)
  const href = httpsUrl(address)
  return (
    <Fragment key={key}>
      {href ? anchor(href, 0, address) : address}
      {end < raw.length &&
        inline(markdown.Lexer.lexInline(raw.slice(end), markdown.defaults), depth)}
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
  return text.split('\n').map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line}
    </Fragment>
  ))
}

function asWritten(raw: string, key: number): ReactNode {
  return (
    <p key={key} className={styles.raw}>
      {raw.replace(/\n+$/, '')}
    </p>
  )
}

// 前面有奇数个反斜杠的竖线才是转义过的
const SEPARATOR = /(?<!(?<!\\)\\(?:\\\\)*)\|/

// GFM 会丢掉比表头多出来的单元格
function losesCells(table: Tokens.Table): boolean {
  return table.raw
    .trimEnd()
    .split('\n')
    .slice(2)
    .some((row) => {
      const cells = row.trim().split(SEPARATOR)
      if (cells[0] === '') cells.shift()
      if (cells.at(-1) === '') cells.pop()
      return cells.length > table.header.length
    })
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
        return <code key={key}>{t.text}</code>
      case 'br':
        return <br key={key} />
      case 'image':
        return <Fragment key={key}>{children()}</Fragment>
      case 'link': {
        // 有定义时脚注写法会被认成链接，方括号随之丢失
        if (t.raw.startsWith('[^')) return t.raw
        if (!inLink && t.raw === t.text) return bareLink(t.raw, key, depth)
        const href = inLink ? null : httpsUrl(t.href)
        if (!href) return <Fragment key={key}>{children()}</Fragment>
        const label = t.tokens ?? []
        // 没有文字的链接读屏软件读不出去向，也点不到
        return anchor(href, key, hasText(label) ? inline(label, depth + 1, true) : href)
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
              <code>{t.text}</code>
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
  try {
    // 不传选项：传了会整个替换默认值，GFM 表格随之失效
    return blocks(markdown.lexer(source), { label, wideTables: 0 })
  } catch (error) {
    // 上面的层数上限管不到切词：marked 按嵌套层数递归，过深时它自己就栈溢出
    if (!(error instanceof RangeError)) throw error
    return asWritten(source, 0)
  }
}

// label：一页里有多个 Markdown 时，用它让表格区域名不重复
export function Markdown({ source, label = '' }: { source: string; label?: string }): ReactNode {
  return <div className={styles.root}>{render(source, label)}</div>
}
