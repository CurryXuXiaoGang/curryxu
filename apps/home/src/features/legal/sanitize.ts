import DOMPurify from 'dompurify'

export const ALLOWED_TAGS = [
  'h2',
  'h3',
  'p',
  'ul',
  'ol',
  'li',
  'strong',
  'em',
  'br',
  'a',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
]

/** pageTitle：页面已经显示的标题。正文开头重复它时去掉（正文文件秘书 App 直接用，自己要带标题） */
export function sanitizeLegalHtml(html: string, pageTitle?: string): string {
  // 页面已有一个 h1；改名在净化之前做，改坏了也还要过一遍净化
  const demoted = html.replace(/<(\/?)h1(?=[\s/>])/gi, '<$1h2')
  // 完整文档只会取到 body
  const body = DOMPurify.sanitize(demoted, {
    ALLOWED_TAGS,
    ALLOWED_ATTR: ['href'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
    // 在缺省名单（script、style、noscript 等）上追加
    ADD_FORBID_CONTENTS: ['title', 'textarea', 'option'],
    RETURN_DOM: true,
  })
  // 框架集文档（frameset）没有 body
  if (!body) return ''
  // 只看开头的那一个：后面的、表格里的同名标题是正文的一部分
  const first = [...body.childNodes].find(
    // 跳过标签之间的空白；空段落之类的元素也算开头
    (node) => node.nodeType !== Node.TEXT_NODE || node.textContent?.trim(),
  )
  if (first && /^H[23]$/.test(first.nodeName) && first.textContent?.trim() === pageTitle) {
    first.remove()
  }
  // 宽表格在自己的容器里滚动。在节点上包装：对字符串做替换会改到链接地址里的 <table>
  for (const table of body.querySelectorAll('table')) {
    const scroller = body.ownerDocument.createElement('div')
    scroller.setAttribute('data-table-scroll', '')
    table.replaceWith(scroller)
    scroller.append(table)
  }
  return body.innerHTML
}
