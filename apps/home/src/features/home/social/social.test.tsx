import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../../lib/i18n'
import { SwitchLang } from '../../../lib/i18n/testing'
import { contrastRatio, parseColor, readTokens } from '../../../styles/contrast'
import type { SocialConfig } from './config'
import { visiblePlatforms } from './platforms'
import styles from './social.module.css'
import { SocialRow } from './SocialRow'

function open(config?: SocialConfig) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
  return render(
    <I18nProvider>
      <SwitchLang to="en" />
      <SocialRow config={config} />
    </I18nProvider>,
  )
}

const ALL: SocialConfig = {
  wechat: { qr: '/qr.png' },
  youtube: { url: 'https://example.com/youtube' },
  reddit: { url: 'https://example.com/reddit' },
  x: { url: 'https://example.com/x' },
  telegram: { url: 'https://example.com/telegram' },
  instagram: { url: 'https://example.com/instagram' },
  facebook: { url: 'https://example.com/facebook' },
  xiaohongshu: { url: 'https://example.com/xiaohongshu' },
  douyin: { url: 'https://example.com/douyin', handle: '@curry' },
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('自媒体入口', () => {
  it('自媒体入口 / 只显示配置了的平台', () => {
    open({
      youtube: { url: 'https://example.com/youtube' },
      douyin: { url: 'https://example.com/douyin', handle: '@curry' },
    })
    expect(screen.getByRole('heading', { level: 2, name: '在这些平台找到我' })).toBeInTheDocument()
    const links = screen.getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['抖音@curry', 'YouTube'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://example.com/douyin',
      'https://example.com/youtube',
    ])
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener')
    }
    expect(screen.queryByRole('button', { name: /暂停|微信公众号/ })).toBeNull()
  })

  it('自媒体入口：九个平台按固定顺序，公众号是按钮', () => {
    open(ALL)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '抖音@curry',
      '小红书',
      'Facebook',
      'Instagram',
      'Telegram',
      'X',
      'Reddit',
      'YouTube',
      '微信公众号',
    ])
    expect(screen.getByRole('button', { name: '微信公众号' })).toHaveAttribute('type', 'button')
  })

  it('自媒体入口：英文界面的标题和平台名', async () => {
    open(ALL)
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Find me on' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Douyin\s*@curry$/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'rednote' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'WeChat' })).toBeInTheDocument()
  })

  it('自媒体入口 / 英文界面的平台名：视频号与公众号', async () => {
    const { defaults } = await import('./config')
    open(defaults)
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    expect(screen.getByRole('button', { name: /^WeChat Channels/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^WeChat(?! Channels)/ })).toBeInTheDocument()
  })

  it('自媒体入口 / 一个都没配置', () => {
    open({})
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('自媒体入口：空串、http、javascript 链接和空二维码当作没配置', () => {
    const config: SocialConfig = {
      douyin: { url: '' },
      xiaohongshu: { url: 'http://example.com/a' },
      facebook: { url: 'javascript:alert(1)' },
      instagram: { url: '//example.com/a' },
      wechat: { qr: '' },
    }
    expect(visiblePlatforms(config)).toEqual([])
    open(config)
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('线上的自媒体平台 / 九个平台与各自的地址', async () => {
    vi.stubEnv('VITE_SOCIAL_FIXTURE', '')
    const { defaults, socialConfig } = await import('./config')
    expect(socialConfig).toBe(defaults)
    const urls = {
      douyin:
        'https://www.douyin.com/user/MS4wLjABAAAAtZkLGJqBIAvTzsKUoFxxIDqleDRl93eauRTDgx61ihJnneVJM3TVSZ1qENP-dxQQ',
      xiaohongshu: 'https://www.xiaohongshu.com/user/profile/69168574000000003202bcc3',
      facebook: 'https://www.facebook.com/profile.php?id=61597215337189',
      instagram: 'https://www.instagram.com/curry.xuxiaogang/',
      telegram: 'https://t.me/curryxu',
      x: 'https://x.com/CurryXuXiaoGang',
      youtube: 'https://www.youtube.com/channel/UCSstJCw0XpIyArLLf7IC60w',
    }
    const { 'wechat-channels': channels, wechat, ...links } = defaults
    expect(Object.fromEntries(Object.entries(links).map(([id, entry]) => [id, entry.url]))).toEqual(
      urls,
    )
    expect(wechat?.handle).toBe('小刚AI搭子')
    // 下面核对哈希的是这个文件，这里把配置和它绑在一起
    expect(wechat?.qr).toBe((await import('./wechat-qr.png')).default)
    expect(channels?.handle).toBe('小刚AI搭子')
    expect(channels?.qr).toBe((await import('./wechat-channels.png')).default)

    open(defaults)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '抖音',
      '小红书',
      'Facebook',
      'Instagram',
      'Telegram',
      'X',
      'YouTube',
      '微信视频号小刚AI搭子',
      '微信公众号小刚AI搭子',
    ])
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(
      Object.values(urls),
    )
  })

  it('自媒体入口：测试构建可以用 VITE_SOCIAL_FIXTURE 换掉配置', async () => {
    vi.stubEnv('VITE_SOCIAL_FIXTURE', '{"x":{"url":"https://example.com/x"}}')
    const { socialConfig } = await import('./config')
    expect(socialConfig).toEqual({ x: { url: 'https://example.com/x' } })
  })

  it('自媒体入口：图标是装饰图，深色版按系统外观切换', () => {
    const { container } = open(ALL)
    for (const image of container.querySelectorAll('img')) expect(image).toHaveAttribute('alt', '')
    const first = [...container.querySelectorAll('li:not([aria-hidden])')]
    expect(first.flatMap((item) => [...item.querySelectorAll('img')])).toHaveLength(9)
    const sources = first.flatMap((item) => [...item.querySelectorAll('source')])
    expect(sources.map((source) => source.getAttribute('srcset'))).toEqual(
      ['douyin', 'instagram', 'x'].map((id) => expect.stringContaining(`${id}-dark`)),
    )
    for (const source of sources) {
      expect(source).toHaveAttribute('media', '(prefers-color-scheme: dark)')
    }
  })
})

/** 可切换的"减少动态效果"系统设置 */
function stubReducedMotion(initial: boolean) {
  let matches = initial
  const listeners = new Set<() => void>()
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    get matches() {
      return media === '(prefers-reduced-motion: reduce)' && matches
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }))
  return (next: boolean) =>
    act(() => {
      matches = next
      listeners.forEach((listener) => listener())
    })
}

/** 键盘能停到的链接与按钮 */
const focusable = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLElement>(
    'li a:not([tabindex="-1"]), li button:not([tabindex="-1"])',
  ),
]

const items = (container: HTMLElement) => [...container.querySelectorAll('li')]

/** social.module.css 里声明了动画（none 除外）的选择器 */
function animatedSelectors() {
  const css = readFileSync(join(import.meta.dirname, 'social.module.css'), 'utf8')
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /(^|;)\s*animation(-name)?\s*:(?!\s*none\b)/.test(body))
    .flatMap(([, selectors]) => selectors.split(',').map((selector) => selector.trim()))
}

describe('自媒体滚动可停', () => {
  it('自媒体滚动可停 / 悬停与键盘：九个平台重复四份，只有第一份可读可聚焦', () => {
    const { container } = open(ALL)
    expect(items(container)).toHaveLength(36)
    expect(screen.getAllByRole('listitem')).toHaveLength(9)
    expect(focusable(container)).toEqual(
      items(container)
        .slice(0, 9)
        .map((item) => item.firstElementChild),
    )
    for (const item of items(container).slice(9)) {
      expect(item).toHaveAttribute('aria-hidden', 'true')
      expect(item.firstElementChild).toHaveAttribute('tabindex', '-1')
    }
    expect(screen.getByRole('list').style.getPropertyValue('--loop-duration')).toBe('90s')
  })

  it('自媒体滚动可停：鼠标按下重复的方格不取得焦点，第一份照常', () => {
    const { container } = open(ALL)
    const tiles = items(container).map((item) => item.firstElementChild!)
    // fireEvent 在默认行为被阻止时返回 false
    expect(tiles.slice(0, 9).map((tile) => fireEvent.mouseDown(tile))).toEqual(Array(9).fill(true))
    expect(tiles.slice(9).map((tile) => fireEvent.mouseDown(tile))).toEqual(Array(27).fill(false))
  })

  it('自媒体滚动可停：四个平台每半段重复三份', () => {
    const { douyin, x, reddit, youtube } = ALL
    const { container } = open({ douyin, x, reddit, youtube })
    expect(items(container)).toHaveLength(24)
    expect(screen.getByRole('list').style.getPropertyValue('--loop-duration')).toBe('60s')
    expect(screen.getByRole('button', { name: '暂停' })).toBeInTheDocument()
  })

  it('自媒体滚动可停 / 暂停与继续：按钮文字随状态和语言切换', async () => {
    open(ALL)
    await userEvent.click(screen.getByRole('button', { name: '暂停' }))
    await userEvent.click(screen.getByRole('button', { name: '继续' }))
    expect(screen.getByRole('button', { name: '暂停' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
  })

  it.each([2, 3])('自媒体滚动可停 / 只有两个平台：%i 个平台静止，各一次，没有暂停按钮', (count) => {
    const { douyin, x, youtube } = ALL
    const { container } = open(count === 2 ? { douyin, youtube } : { douyin, x, youtube })
    expect(items(container)).toHaveLength(count)
    expect(focusable(container)).toHaveLength(count)
    expect(screen.queryByRole('button', { name: '暂停' })).toBeNull()
    // jsdom 不跑动画：这一排套的是静止样式，样式表里只有 .loop 之下的规则能让它动
    const wrapper = screen.getByRole('list').parentElement!
    expect(wrapper).toHaveClass(styles.still)
    expect(wrapper).not.toHaveClass(styles.loop)
    const animated = animatedSelectors()
    expect(animated).not.toHaveLength(0)
    expect(animated.filter((selector) => !/^\.loop[ :]/.test(selector))).toEqual([])
  })

  it.each([
    ['横向划动时拦下 touchmove，不留惯性滑动', { clientX: 150, clientY: 105 }, 1, true],
    ['手指抖动时不拦 touchmove', { clientX: 188, clientY: 100 }, 1, false],
    ['竖向划动时不拦 touchmove', { clientX: 190, clientY: 20 }, 1, false],
    ['偏竖的斜划时不拦 touchmove', { clientX: 150, clientY: 40 }, 1, false],
    ['划动中放下第二根手指后不拦 touchmove', { clientX: 150, clientY: 105 }, 2, false],
  ])('自媒体滚动可停 / 触屏划动：%s', (_, to, fingers, blocked) => {
    open(ALL)
    const row = screen.getByRole('list')
    const animation = { currentTime: 0, effect: { getTiming: () => ({ duration: 90_000 }) } }
    row.getAnimations = () => [animation as unknown as Animation]
    const finger = { pointerType: 'touch', isPrimary: true }
    const touches = Array.from({ length: fingers }, () => ({}))
    fireEvent.pointerDown(row, { ...finger, clientX: 200, clientY: 100 })
    fireEvent.pointerMove(row, { ...finger, ...to })
    // fireEvent 在默认行为被阻止时返回 false
    expect(fireEvent.touchMove(row, { touches })).toBe(!blocked)
    fireEvent.pointerUp(row, finger)
    expect(fireEvent.touchMove(row, { touches })).toBe(true)
  })

  it('减少动态效果时不滚动 / 打开前已设置：只渲染一份，没有暂停按钮', () => {
    stubReducedMotion(true)
    const { container } = open(ALL)
    expect(items(container)).toHaveLength(9)
    expect(focusable(container)).toHaveLength(9)
    expect(screen.queryByRole('button', { name: '暂停' })).toBeNull()
  })

  it('减少动态效果时不滚动 / 打开后才设置', () => {
    const setReduced = stubReducedMotion(false)
    const { container } = open(ALL)
    setReduced(true)
    expect(items(container)).toHaveLength(9)
    expect(screen.queryByRole('button', { name: '暂停' })).toBeNull()
    setReduced(false)
    expect(items(container)).toHaveLength(36)
  })

  it('减少动态效果时不滚动：没有 matchMedia 时按未设置处理', () => {
    vi.stubGlobal('matchMedia', undefined)
    const { container } = open(ALL)
    expect(items(container)).toHaveLength(36)
  })
})

/** 记下观察选项和回调，由测试决定何时算"接近" */
function stubIntersectionObserver() {
  const observer = {
    options: undefined as IntersectionObserverInit | undefined,
    report: (() => {}) as (...intersecting: boolean[]) => void,
  }
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        observer.options = options
        observer.report = (...intersecting) =>
          act(() =>
            callback(
              intersecting.map(
                (isIntersecting) => ({ isIntersecting }) as IntersectionObserverEntry,
              ),
              this as unknown as IntersectionObserver,
            ),
          )
      }
      observe() {}
      disconnect() {}
    },
  )
  return observer
}

describe('自媒体图标按需加载', () => {
  const images = (container: HTMLElement) => [...container.querySelectorAll('li img')]
  const sources = (container: HTMLElement) => container.querySelectorAll('li source')
  const withSrc = (container: HTMLElement) =>
    images(container).filter((image) => image.hasAttribute('src'))

  it('自媒体图标按需加载 / 滚近后移动中的方格都有图标', () => {
    const observer = stubIntersectionObserver()
    const { container } = open(ALL)
    expect(images(container)).toHaveLength(36)
    expect(withSrc(container)).toHaveLength(0)
    expect(sources(container)).toHaveLength(0)
    expect(observer.options).toEqual({ rootMargin: '200px 0px' })

    observer.report(false, true)
    expect(withSrc(container)).toHaveLength(36)
    expect(sources(container)).toHaveLength(12)

    observer.report(false)
    expect(withSrc(container)).toHaveLength(36)
    expect(sources(container)).toHaveLength(12)
  })

  it('自媒体图标按需加载：减少动态效果时也一样', () => {
    stubReducedMotion(true)
    const observer = stubIntersectionObserver()
    const { container } = open(ALL)
    expect(images(container)).toHaveLength(9)
    expect(withSrc(container)).toHaveLength(0)

    observer.report(true)
    expect(withSrc(container)).toHaveLength(9)
  })

  it('自媒体图标按需加载：没有 IntersectionObserver 时直接加载', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    const { container } = open(ALL)
    expect(withSrc(container)).toHaveLength(36)
  })
})

describe('公众号二维码', () => {
  // jsdom 没有实现 showModal / close
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
      this.open = false
      this.dispatchEvent(new Event('close'))
    }
  })

  const WECHAT: SocialConfig = { wechat: { qr: '/qr.png', handle: '示例号' } }
  // 配了名字时，方格的可访问名称里还带着名字
  const tile = () => screen.getByRole('button', { name: /^微信公众号/ })
  const dialog = () => screen.queryByRole('dialog', { name: '微信公众号' })

  const closeButton = () => screen.getByRole('button', { name: '关闭' })
  // Esc 走浏览器自己的关闭流程，组件只收到 close 事件
  const pressEscape = () => act(() => screen.getByRole<HTMLDialogElement>('dialog').close())

  it('公众号二维码 / 打开与关闭：键盘打开，关闭后焦点回方格', async () => {
    open(WECHAT)
    expect(dialog()).toBeNull()
    expect(screen.queryByRole('img', { name: '公众号二维码' })).toBeNull()

    tile().focus()
    await userEvent.keyboard('{Enter}')
    expect(dialog()).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '公众号二维码' })).toHaveAttribute('src', '/qr.png')

    await userEvent.click(closeButton())
    expect(dialog()).toBeNull()
    expect(tile()).toHaveFocus()

    // 关掉后还能再打开
    await userEvent.keyboard('{Enter}')
    expect(dialog()).toBeInTheDocument()
  })

  it.each([
    ['第一份', 0],
    ['重复份', -1],
  ])('公众号二维码 / 用指针打开后关闭：点%s，焦点不落在这一排', async (_, index) => {
    const { container } = open(ALL)
    const tiles = [...container.querySelectorAll<HTMLElement>('li button')]
    await userEvent.click(tiles.at(index)!)
    // 打开时这一排就不能留着焦点：浏览器关弹窗时会把它还回来
    expect(screen.getByRole('list')).not.toContainElement(document.activeElement as HTMLElement)
    pressEscape()
    expect(screen.getByRole('list')).not.toContainElement(document.activeElement as HTMLElement)
  })

  it('公众号二维码 / 用指针打开后关闭：之前点过的链接方格也不留焦点', async () => {
    const { container } = open(ALL)
    screen.getByRole('link', { name: 'YouTube' }).focus()
    await userEvent.click([...container.querySelectorAll<HTMLElement>('li button')].at(-1)!)
    expect(document.body).toHaveFocus()
  })

  it('公众号二维码 / 打开与关闭：先用指针开过，再用键盘打开仍还焦点', async () => {
    open(WECHAT)
    await userEvent.click(tile())
    await userEvent.click(closeButton())
    expect(tile()).not.toHaveFocus()

    tile().focus()
    await userEvent.keyboard('{Enter}')
    pressEscape()
    expect(tile()).toHaveFocus()
  })

  it('公众号二维码 / 说明里带公众号名字：中英文', async () => {
    open(WECHAT)
    await userEvent.click(tile())
    expect(dialog()).toHaveAccessibleDescription('用微信扫一扫，或在微信里搜「示例号」')
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    expect(screen.getByRole('dialog', { name: 'WeChat' })).toHaveAccessibleDescription(
      'Scan with WeChat, or search for “示例号” in WeChat',
    )
    expect(screen.getByRole('img', { name: 'WeChat official account QR code' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
  })

  it('公众号二维码 / 说明里带公众号名字：特殊字符原样显示', async () => {
    open({ wechat: { qr: '/qr.png', handle: '$&号' } })
    await userEvent.click(tile())
    expect(dialog()).toHaveAccessibleDescription('用微信扫一扫，或在微信里搜「$&号」')
  })

  it('线上的自媒体平台 / 公众号二维码可扫：弹窗说明带公众号名字', async () => {
    const { defaults } = await import('./config')
    open(defaults)
    await userEvent.click(tile())
    expect(dialog()).toHaveAccessibleDescription('用微信扫一扫，或在微信里搜「小刚AI搭子」')
  })

  it('线上的自媒体平台 / 公众号二维码可扫：图片与 owner 给的原图一致，720×720', () => {
    const png = readFileSync(join(import.meta.dirname, 'wechat-qr.png'))
    expect(createHash('sha256').update(png).digest('hex')).toBe(
      'dad47e6e96cdf3501a75b47a0329504664ebe3882037621e43e6e37b181df216',
    )
    // IHDR 紧跟在 8 字节签名和 8 字节块头之后
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([720, 720])
  })

  it('线上的自媒体平台 / 视频号二维码可扫：图片与 owner 给的原图一致，720×720', () => {
    const png = readFileSync(join(import.meta.dirname, 'wechat-channels.png'))
    expect(createHash('sha256').update(png).digest('hex')).toBe(
      'b60cf37e50e58951bbdfdd03ed0be5329f480219d84094311816dc4ec333e866',
    )
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([720, 720])
  })

  it('线上的自媒体平台 / 视频号二维码可扫：弹窗说明带视频号名字', async () => {
    const { defaults } = await import('./config')
    open(defaults)
    await userEvent.click(screen.getByRole('button', { name: /^微信视频号/ }))
    expect(screen.getByRole('dialog', { name: '微信视频号' })).toHaveAccessibleDescription(
      '用微信扫一扫，或在微信里搜「小刚AI搭子」',
    )
  })

  const BOTH: SocialConfig = { wechat: { qr: '/qr.png' }, 'wechat-channels': { qr: '/c.png' } }
  const channelsTile = () => screen.getByRole('button', { name: '微信视频号' })

  it('公众号二维码 / 视频号的弹窗：标题、图片和焦点都是自己的', async () => {
    open(BOTH)
    channelsTile().focus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('dialog', { name: '微信视频号' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '视频号二维码' })).toHaveAttribute('src', '/c.png')
    await userEvent.click(screen.getByRole('button', { name: '关闭' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(channelsTile()).toHaveFocus()

    tile().focus()
    await userEvent.keyboard('{Enter}')
    expect(dialog()).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '关闭' }))
    expect(tile()).toHaveFocus()
  })

  it('公众号二维码 / 视频号的弹窗：从重复的方格打开，焦点不落在这一排', async () => {
    const { container } = open({ ...ALL, 'wechat-channels': { qr: '/c.png' } })
    const tiles = [...container.querySelectorAll<HTMLElement>('li button')].filter((button) =>
      button.textContent!.includes('视频号'),
    )
    expect(tiles.length).toBeGreaterThan(1)
    await userEvent.click(tiles.at(-1)!)
    act(() => screen.getByRole<HTMLDialogElement>('dialog', { name: '微信视频号' }).close())
    expect(document.body).toHaveFocus()
  })

  it('公众号二维码 / 视频号的弹窗：只配置视频号时一个按钮、一个弹窗', () => {
    const { container } = open({ 'wechat-channels': { qr: '/c.png' } })
    expect(screen.getAllByRole('button')).toContain(channelsTile())
    expect(container.querySelectorAll('li button')).toHaveLength(1)
    expect(container.querySelectorAll('dialog')).toHaveLength(1)
  })

  it('公众号二维码 / 没有二维码：视频号二维码为空时没有方格和弹窗', () => {
    const { container } = open({ youtube: ALL.youtube, 'wechat-channels': { qr: '' } })
    expect(screen.queryByRole('button', { name: '微信视频号' })).toBeNull()
    expect(container.querySelector('dialog')).toBeNull()
  })

  it('公众号二维码 / 没有配置名字：中英文', async () => {
    open({ wechat: { qr: '/qr.png' } })
    await userEvent.click(tile())
    expect(dialog()).toHaveAccessibleDescription('用微信扫一扫')
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Scan with WeChat')
  })

  it('公众号二维码 / 没有二维码：没有方格，也没有弹窗', () => {
    const { container } = open({ youtube: ALL.youtube, wechat: { qr: '' } })
    expect(screen.queryByRole('button', { name: '微信公众号' })).toBeNull()
    expect(container.querySelector('dialog')).toBeNull()
  })
})

describe('自媒体图标', () => {
  const dir = join(import.meta.dirname, 'icons')
  const files = readdirSync(dir).filter((name) => name.endsWith('.svg'))
  const read = (name: string) => readFileSync(join(dir, name), 'utf8')

  it('自媒体入口：图标只有图形，没有脚本、元数据和外部引用', () => {
    expect(files).toHaveLength(13)
    for (const name of files) {
      expect(read(name), name).not.toMatch(
        /<(script|style|metadata|image|foreignObject)|href=|data:|currentColor| on\w+=/,
      )
    }
  })

  it('外观与小屏可访问：深色下每个平台图标与方格底色的对比度 ≥ 3:1', () => {
    const tokens = readFileSync(join(import.meta.dirname, '../../../styles/tokens.css'), 'utf8')
    const tile = parseColor(readTokens(tokens, 'dark')['surface-warm'])
    for (const { id, icon, darkIcon } of visiblePlatforms({
      ...ALL,
      'wechat-channels': { qr: '/c.png' },
    })) {
      const svg = read(`${id}${darkIcon ? '-dark' : ''}.svg`)
      expect(darkIcon ?? icon).toContain(id)
      // 抖音错位的青、红两层只是衬边，辨认靠主体（最后一层）
      const colours = [...svg.matchAll(/(?:fill|stop-color)="(#[0-9A-Fa-f]{6})"/g)].map((m) => m[1])
      expect(colours.length, id).toBeGreaterThan(0)
      for (const colour of id === 'douyin' ? colours.slice(-1) : colours) {
        expect(contrastRatio(parseColor(colour), tile), `${id} ${colour}`).toBeGreaterThanOrEqual(3)
      }
    }
  })
})
