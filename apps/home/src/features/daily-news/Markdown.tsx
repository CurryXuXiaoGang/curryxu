import { marked, type Token, type Tokens } from 'marked'
import { Fragment, type ReactNode } from 'react'
import styles from './Markdown.module.css'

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

// GFM 只认空格作为裸地址的结尾，中文标点和它后面的话会一起进链接
function bareLink(raw: string, key: number): ReactNode {
  const end = raw.search(/[。，、；：！？（）【】「」『』《》“”]/)
  const address = end < 0 ? raw : raw.slice(0, end)
  const href = httpsUrl(address)
  return (
    <Fragment key={key}>
      {href ? anchor(href, 0, address) : address}
      {end >= 0 && inline(marked.Lexer.lexInline(raw.slice(end)))}
    </Fragment>
  )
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

// GFM 会丢掉比表头多出来的单元格
function losesCells(table: Tokens.Table): boolean {
  return table.raw
    .trimEnd()
    .split('\n')
    .slice(2)
    .some(
      (row) =>
        row
          .trim()
          .replace(/^\||(?<!\\)\|$/g, '')
          .split(/(?<!\\)\|/).length > table.header.length,
    )
}

type Context = { wideTables: number }

function inline(tokens: Token[], inLink = false): ReactNode[] {
  return tokens.map((token, key) => {
    const t = token as Tokens.Generic
    const children = () => inline(t.tokens ?? [], inLink)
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
        if (!inLink && t.raw === t.text) return bareLink(t.raw, key)
        const href = inLink ? null : httpsUrl(t.href)
        if (!href) return <Fragment key={key}>{children()}</Fragment>
        return anchor(href, key, inline(t.tokens ?? [], true))
      }
      default:
        return <Fragment key={key}>{withBreaks(t.raw)}</Fragment>
    }
  })
}

function table(token: Tokens.Table, key: number, context: Context): ReactNode {
  if (losesCells(token)) return asWritten(token.raw, key)

  const cell = (Tag: 'th' | 'td', { tokens, align }: Tokens.TableCell, i: number) => (
    <Tag key={i} data-align={align ?? undefined}>
      {inline(tokens)}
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

  if (token.header.length <= 3) return <Fragment key={key}>{content}</Fragment>
  context.wideTables += 1
  return (
    <div
      key={key}
      className={styles.wide}
      role="region"
      aria-label={`表格 ${context.wideTables}`}
      // 横向滚动的区域要能用键盘聚焦，否则键盘用户看不到右侧的列
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
    >
      {content}
    </div>
  )
}

function blocks(tokens: Token[], context: Context): ReactNode[] {
  return tokens.map((token, key) => {
    const t = token as Tokens.Generic
    switch (t.type) {
      case 'space':
        return null
      case 'heading': {
        // 页面只有一个 h1，部分标题是 h2
        const Tag = t.depth <= 3 ? 'h3' : 'h4'
        return <Tag key={key}>{inline(t.tokens ?? [])}</Tag>
      }
      case 'paragraph':
        return <p key={key}>{inline(t.tokens ?? [])}</p>
      // 紧凑列表项里的文字，外面不套段落
      case 'text':
      case 'checkbox':
        return <Fragment key={key}>{inline([t])}</Fragment>
      case 'list': {
        const { ordered, start, items } = t as Tokens.List
        const Tag = ordered ? 'ol' : 'ul'
        return (
          <Tag key={key} start={ordered && start !== 1 ? Number(start) : undefined}>
            {items.map((item, i) => (
              <li key={i}>{blocks(item.tokens, context)}</li>
            ))}
          </Tag>
        )
      }
      case 'blockquote':
        return <blockquote key={key}>{blocks(t.tokens ?? [], context)}</blockquote>
      case 'table':
        return table(t as Tokens.Table, key, context)
      case 'hr':
        return <hr key={key} />
      case 'code':
        return (
          // 长代码行横向滚动，同样要能用键盘聚焦
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          <pre key={key} tabIndex={0}>
            <code>{t.text}</code>
          </pre>
        )
      default:
        return asWritten(t.raw, key)
    }
  })
}

function render(source: string): ReactNode {
  try {
    // 不传选项：传了会整个替换默认值，GFM 表格随之失效
    return blocks(marked.lexer(source), { wideTables: 0 })
  } catch (error) {
    // marked 按嵌套层数递归，嵌套过深会栈溢出；宁可不排版也不能整页打不开
    if (!(error instanceof RangeError)) throw error
    return asWritten(source, 0)
  }
}

export function Markdown({ source }: { source: string }): ReactNode {
  return <div className={styles.root}>{render(source)}</div>
}
