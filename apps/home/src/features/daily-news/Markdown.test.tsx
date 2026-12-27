import { act, cleanup, render } from '@testing-library/react'
import { marked } from 'marked'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Markdown } from './Markdown'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const show = (source: string) => render(<Markdown source={source} />).container

const links = (source: string) =>
  Array.from(show(source).querySelectorAll('a'), (a) => a.getAttribute('href'))

describe('早报按不可信内容显示', () => {
  it('标签与脚本：原样可见，不产生元素', () => {
    const el = show(
      '用 <session id> 标记\n\n<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>',
    )
    expect(el.textContent).toContain('<session id>')
    expect(el.textContent).toContain('<script>alert(1)</script>')
    expect(el.textContent).toContain('<img src=x onerror=alert(1)>')
    expect(el.querySelector('script, img')).toBeNull()
  })

  it('非 https 链接与图片：javascript、http、相对链接只显示文字', () => {
    const el = show(
      [
        '[a](javascript:alert(1)) [b](http://x.test) [c](/login) [e](//x.test/p)',
        '[f](JaVaScRiPt:alert(1)) [g](javascript&#58;alert(1)) [h](&#106;avascript:alert(1))',
        'http://y.test www.z.test me@x.test <ftp://x.test> [r][ref]',
        '',
        '[ref]: data:text/html,x',
      ].join('\n'),
    )
    expect(el.querySelector('a')).toBeNull()
    for (const text of ['a b c e', 'f g h', 'http://y.test www.z.test me@x.test', 'r']) {
      expect(el.textContent).toContain(text)
    }
  })

  it('非 https 链接与图片：https 链接新窗口打开且不带来源', () => {
    const a = show('[d **粗** `码`](https://x.test/p)').querySelector('a')!
    expect(a.getAttribute('href')).toBe('https://x.test/p')
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.getAttribute('rel')).toBe('noopener noreferrer')
    expect(a.textContent).toBe('d 粗 码')
    expect(a.querySelector('strong, b')).not.toBeNull()
  })

  it('非 https 链接与图片：引用式链接与裸 https 地址成为链接', () => {
    expect(links('[a][r] https://y.test/q <https://z.test/>\n\n[r]: https://x.test/r')).toEqual([
      'https://x.test/r',
      'https://y.test/q',
      'https://z.test/',
    ])
  })

  it('非 https 链接与图片：裸地址在中文标点处结束，后面的字不进链接', () => {
    const source = '见 https://x.test/a。然后（https://x.test/b），完'
    const el = show(source)
    expect(Array.from(el.querySelectorAll('a'), (a) => a.textContent)).toEqual([
      'https://x.test/a',
      'https://x.test/b',
    ])
    expect(el.textContent).toBe(source)
  })

  it('非 https 链接与图片：地址写成解析后的完整形式，不会被当成站内相对地址', () => {
    expect(links('[z](https:login) [q](https://x.test/?a=1&amp;b=2)')).toEqual([
      'https://login/',
      'https://x.test/?a=1&b=2',
    ])
  })

  it('非 https 链接与图片：图片只显示替代文字', () => {
    const el = show(
      '![替代 *斜* &amp;](https://x.test/i.png)\n\n[![图链](https://x.test/i.png)](https://x.test/p)',
    )
    expect(el.textContent).toContain('替代 斜 &')
    expect(el.querySelector('img')).toBeNull()
    expect(el.querySelector('a')?.textContent).toBe('图链')
  })

  it('没见过的写法与宽表格：6 列表格在可聚焦区域内，3 列不包', () => {
    const row = (n: number, cell: string) => `|${Array(n).fill(cell).join('|')}|`
    const table = (n: number) => [row(n, 'h'), row(n, '-'), row(n, 'c')].join('\n')
    const el = show([table(6), table(3), table(4)].join('\n\n'))
    expect(el.querySelectorAll('table')).toHaveLength(3)
    const regions = el.querySelectorAll('[role="region"]')
    expect(Array.from(regions, (r) => r.getAttribute('aria-label'))).toEqual(['表格 1', '表格 2'])
    for (const region of regions) {
      expect(region.getAttribute('tabindex')).toBe('0')
      expect(region.querySelector('table')).not.toBeNull()
    }
    expect(el.querySelectorAll('table')[1].closest('[role="region"]')).toBeNull()
  })

  it('没见过的写法与宽表格：表格对齐与单元格内容保留', () => {
    const el = show('| a | b |\n|:-:|--:|\n| 1 \\| 2 | `x\\|y` &lt; |')
    const cells = el.querySelectorAll('td')
    expect(Array.from(cells, (c) => c.textContent)).toEqual(['1 | 2', 'x|y <'])
    expect(Array.from(cells, (c) => c.getAttribute('data-align'))).toEqual(['center', 'right'])
  })

  it('没见过的写法与宽表格：单元格多于表头时整张表按原文显示', () => {
    const el = show('| a | b |\n|-|-|\n| 1 | 2 | 多出来的 |')
    expect(el.textContent).toContain('| 1 | 2 | 多出来的 |')
    expect(el.querySelector('table')).toBeNull()
  })

  it('没见过的写法与宽表格：3 列以内的表格包在不带 region 的滚动层里', () => {
    const el = show(`| a | b |\n|-|-|\n| 1 | ${'x'.repeat(80)} |`)
    const wrapper = el.querySelector('table')!.parentElement!
    expect(wrapper.tagName).toBe('DIV')
    expect(wrapper.parentElement).toBe(el.firstElementChild)
    expect(wrapper.className).not.toBe('')
    expect(wrapper.getAttribute('role')).toBeNull()
    expect(wrapper.getAttribute('tabindex')).toBeNull()
  })

  it('没见过的写法与宽表格：区域名带上调用方给的前缀', () => {
    const source = '|a|b|c|d|\n|-|-|-|-|\n|1|2|3|4|'
    const { container } = render(<Markdown source={source} label="重点新闻" />)
    expect(container.querySelector('[role="region"]')?.getAttribute('aria-label')).toBe(
      '重点新闻表格 1',
    )
  })

  it('没见过的写法与宽表格：两个反斜杠后的竖线仍分隔单元格，不丢字', () => {
    const el = show('|a|b|\n|-|-|\n|1|2\\\\|多出|')
    expect(el.textContent).toContain('多出')
    expect(el.querySelector('table')).toBeNull()
    cleanup()
    expect(show('|a|b|\n|-|-|\n|1|2\\\\\\|3|').querySelector('table')).not.toBeNull()
  })

  it.each([
    ['``` 说明文字\nx\n```', '说明文字'],
    ['```js title="x" 更多\nx\n```', 'title="x" 更多'],
    ['~~~说明 文字\nx\n~~~', '说明 文字'],
  ])('没见过的写法与宽表格：代码围栏首行的多余文字可见（%s）', (source, extra) => {
    const el = show(source)
    expect(el.textContent).toContain(extra)
    expect(el.querySelector('pre')?.textContent).toBe('x')
  })

  it('没见过的写法与宽表格：单独的语言名不显示', () => {
    expect(show('```c++\nx\n```').textContent).toBe('x')
  })

  it.each([
    ['列表', `${'- '.repeat(300)}底`, 'ul'],
    ['引用', `${'> '.repeat(900)}底`, 'blockquote'],
    ['删除线', `${'~~a '.repeat(200)}底${' a~~'.repeat(200)}`, 'del'],
    ['强调', `${'*a **'.repeat(100)}底${'** a*'.repeat(100)}`, 'em, strong'],
  ])('没见过的写法与宽表格：%s嵌套超过 8 层后按原文显示', (_, source, selector) => {
    const el = show(source)
    let deepest = 0
    for (const node of el.querySelectorAll(selector)) {
      let depth = 0
      for (let n: Element | null = node; n && n !== el; n = n.parentElement) {
        if (n.matches('ul, blockquote, del, em, strong')) depth += 1
      }
      deepest = Math.max(deepest, depth)
    }
    expect(deepest).toBe(8)
    expect(el.textContent).toContain('底')
  })

  it.each([
    ['https://zh.wikipedia.org/wiki/苹果（公司）', 'https://zh.wikipedia.org/wiki/苹果（公司）'],
    ['（见 https://x.test/w/甲（乙））', 'https://x.test/w/甲（乙）'],
    ['https://x.test/a（未闭合', 'https://x.test/a'],
    ['https://x.test/a…后', 'https://x.test/a'],
    ['https://x.test/a‘引’', 'https://x.test/a'],
    ['https://x.test/a\u3000后', 'https://x.test/a'],
  ])('非 https 链接与图片：裸地址 %s 的结束位置', (source, address) => {
    const el = show(source)
    expect(el.querySelector('a')?.textContent).toBe(address)
    expect(el.textContent).toBe(source)
  })

  it.each([
    'https://good.com@evil.test/',
    '[好](https://good.com@evil.test/)',
    '<https://u:p@evil.test/>',
  ])('非 https 链接与图片：带用户信息的地址 %s 不成为链接', (source) => {
    const el = show(source)
    expect(el.querySelector('a')).toBeNull()
    expect(el.textContent).not.toBe('')
  })

  it('没见过的写法与宽表格：3 列以内的表格只在溢出时可用键盘聚焦，尺寸变化后重新判断', () => {
    let content = 500
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(() => content)
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300)
    let resize = () => {}
    const disconnect = vi.fn()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback
        }
        observe() {}
        disconnect = disconnect
      },
    )
    const view = render(<Markdown source={'| a |\n|-|\n| 1 |'} />)
    const wrapper = view.container.querySelector('table')!.parentElement!
    expect(wrapper.getAttribute('tabindex')).toBe('0')
    expect(wrapper.getAttribute('role')).toBeNull()
    content = 300
    act(() => resize())
    expect(wrapper.getAttribute('tabindex')).toBeNull()
    view.unmount()
    expect(disconnect).toHaveBeenCalled()
  })

  it('没见过的写法与宽表格：没有 ResizeObserver 时按渲染后的尺寸判断', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(500)
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300)
    const el = show('| a |\n|-|\n| 1 |')
    expect(el.querySelector('table')!.parentElement!.getAttribute('tabindex')).toBe('0')
  })

  it.each([
    ['官网 https://openai.com（详见公告）发布', 'https://openai.com'],
    ['https://x.test:8443（备用）', 'https://x.test:8443'],
    ['https://x.test/（首页）', 'https://x.test/（首页）'],
    ['https://x.test?q=甲（乙）', 'https://x.test?q=甲（乙）'],
  ])('非 https 链接与图片：%s 只有主机名后有路径时括号才算地址', (source, address) => {
    const el = show(source)
    expect(el.querySelector('a')?.textContent).toBe(address)
    expect(el.textContent).toBe(source)
  })

  it('没见过的写法与宽表格：带下划线的语言名不显示', () => {
    expect(show('```c_sharp\nx\n```').textContent).toBe('x')
  })

  it('没见过的写法与宽表格：标题降级', () => {
    const el = show('# 一\n\n## 二\n\n### 三\n\n#### 四\n\n###### 六')
    expect(Array.from(el.querySelectorAll('h3'), (h) => h.textContent)).toEqual(['一', '二', '三'])
    expect(Array.from(el.querySelectorAll('h4'), (h) => h.textContent)).toEqual(['四', '六'])
    expect(el.querySelector('h1, h2, h5, h6')).toBeNull()
  })

  it.each([
    '::: note',
    '[注]: 不是链接定义的话',
    '脚注[^1]',
    '[^1]: 脚注内容',
    '- [ ] 未完成',
    '- [x] 已完成',
    '3~5 天和 8~10 天',
    '&nosuch; &copyx;',
  ])('没见过的写法与宽表格：%s 的文字可见', (source) => {
    expect(show(source).textContent).toContain(source.replace(/^- /, ''))
  })

  it('没见过的写法与宽表格：有定义的脚注写法保留方括号', () => {
    const el = show('正文[^1]\n\n[^1]: https://x.test/n')
    expect(el.textContent).toContain('正文[^1]')
    expect(el.textContent).toContain('[^1]: https://x.test/n')
  })

  it.each([
    ['AT&amp;T &lt;b&gt; &quot;q&quot; &hellip;', 'AT&T <b> "q" …'],
    ['AT&T &#65; &#x1F600;', 'AT&T A 😀'],
    ['&amp;lt; &amp;#65; &#38;amp; \\&amp;', '&lt; &#65; &amp; &amp;'],
    ['`a &amp;&amp; <b>`', 'a &amp;&amp; <b>'],
    ['```\n&lt;x&gt;\n```', '&lt;x&gt;'],
    ['\\<tag\\> \\*', '<tag> *'],
  ])('没见过的写法与宽表格：字符实体 %s 显示作者写的字符', (source, expected) => {
    expect(show(source).textContent).toBe(expected)
  })

  it('没见过的写法与宽表格：段内换行照样换行', () => {
    const el = show('甲\n乙  \n丙')
    expect(el.querySelectorAll('br')).toHaveLength(2)
    expect(el.textContent).toBe('甲乙丙')
  })

  it('没见过的写法与宽表格：列表、引用、代码、删除线、分隔线', () => {
    const el = show('3. 三\n4. 四\n\n> 引\n\n~~删~~\n\n---\n\n```js\ncode\n```')
    expect(el.querySelector('ol')?.getAttribute('start')).toBe('3')
    expect(el.querySelectorAll('li')).toHaveLength(2)
    expect(el.querySelector('blockquote')?.textContent).toBe('引')
    expect(el.querySelector('del')?.textContent).toBe('删')
    expect(el.querySelector('hr')).not.toBeNull()
    expect(el.querySelector('pre code')?.textContent).toBe('code')
  })

  it.each(['> ', '- '])('没见过的写法与宽表格：嵌套过深（%s）时按原文显示', (mark) => {
    const source = `${mark.repeat(5000)}底`
    expect(show(source).textContent).toBe(source)
  })
})

describe('中文与标点相邻的加粗', () => {
  it.each([
    ['**内容总结：**作者', '内容总结：'],
    ['**50%**的人', '50%'],
    ['使用**“开源”**模型', '“开源”'],
    ['**影响（重要）**开发者', '影响（重要）'],
    ['见**（附录）**。', '（附录）'],
    ['中**%**文', '%'],
    ['**注：**是**好**的', '注：'],
    ['说：**是**的', '是'],
    ['**`npm i`**命令', 'npm i'],
    ['运行**`npm i`**即可', 'npm i'],
    ['详见**[文档](https://x.test/d)**。', '文档'],
    ['- **要点：**内容', '要点：'],
    ['| a |\n|-|\n| **涨幅：**很大 |', '涨幅：'],
    ['見**「かな」**です', '「かな」'],
  ])('%s 显示为加粗且不留星号', (source, bold) => {
    const el = show(source)
    expect(el.querySelector('strong')?.textContent).toBe(bold)
    expect(el.textContent).not.toContain('**')
  })

  it('裸地址后面剩下的话里同样生效', () => {
    const el = show('https://x.test/a，**结论：**可行')
    expect(el.querySelector('strong')?.textContent).toBe('结论：')
    expect(el.textContent).not.toContain('**')
  })

  it.each([
    '`**内容总结：**作者`',
    '```\n**内容总结：**作者\n```',
    'https://x.test/?q=**中**文',
    '<https://x.test/a?q=**中>',
    '\\*\\*内容总结：\\*\\*作者',
    'a ** 中文 ** b',
    '2**n 的值',
  ])('%s 不因此变成加粗', (source) => {
    expect(show(source).querySelector('strong')).toBeNull()
  })

  it('不改动全局的 marked', () => {
    show('**内容总结：**作者')
    expect(marked.parseInline('**内容总结：**作者')).toBe('**内容总结：**作者')
  })

  it.each([
    ['星号与标点交替', '中**：'.repeat(3000)],
    ['只有开头', '中**“'.repeat(3000)],
    ['长星号串', `中${'*'.repeat(20000)}“`],
    ['像地址的长串', `${'https://'.repeat(3000)}**中`],
  ])('恶意输入（%s）在限时内显示完', (_, source) => {
    const start = performance.now()
    show(source)
    expect(performance.now() - start).toBeLessThan(3000)
  })
})

describe('没有文字的链接', () => {
  it.each([
    '[](https://x.test/p)',
    '[![](https://x.test/i.png)](https://x.test/p)',
    '[ ](https://x.test/p)',
    '[`  `](https://x.test/p)',
  ])('%s 用地址作链接文字', (source) => {
    expect(show(source).querySelector('a')?.textContent).toBe('https://x.test/p')
  })
})

it.each([
  ['~~**重点**~~', '重点'],
  ['~**中**~', '中'],
  ['~~内容：**重点**~~', '重点'],
  ['~~**内容：**重点~~', '内容：'],
  ['~~重点**内容**~~。', '内容'],
])('放宽加粗不影响删除线：%s', (source, bold) => {
  const el = show(source)
  expect(el.querySelector('strong')?.textContent).toBe(bold)
  // 单个 ~ 按原样显示，成对的才是删除线
  expect(el.querySelector('del') !== null).toBe(source.startsWith('~~'))
  expect(el.textContent).not.toContain('**')
  expect(el.textContent).not.toContain('~~')
})
