import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../../lib/i18n'
import { SwitchLang } from '../../../lib/i18n/testing'
import { contrastRatio, parseColor, readTokens } from '../../../styles/contrast'
import type { SocialConfig } from './config'
import { visiblePlatforms } from './platforms'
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
    expect(screen.getByRole('link', { name: 'Xiaohongshu' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'WeChat' })).toBeInTheDocument()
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

  it('自媒体入口：仓库里的缺省配置是空的', async () => {
    vi.stubEnv('VITE_SOCIAL_FIXTURE', '')
    const { defaults, socialConfig } = await import('./config')
    expect(defaults).toEqual({})
    expect(socialConfig).toEqual({})
  })

  it('自媒体入口：测试构建可以用 VITE_SOCIAL_FIXTURE 换掉配置', async () => {
    vi.stubEnv('VITE_SOCIAL_FIXTURE', '{"x":{"url":"https://example.com/x"}}')
    const { socialConfig } = await import('./config')
    expect(socialConfig).toEqual({ x: { url: 'https://example.com/x' } })
  })

  it('自媒体入口：图标是装饰图，深色版按系统外观切换', () => {
    const { container } = open(ALL)
    for (const image of container.querySelectorAll('img')) expect(image).toHaveAttribute('alt', '')
    expect(container.querySelectorAll('img')).toHaveLength(9)
    const sources = [...container.querySelectorAll('source')]
    expect(sources.map((source) => source.getAttribute('srcset'))).toEqual(
      ['douyin', 'instagram', 'x'].map((id) => expect.stringContaining(`${id}-dark`)),
    )
    for (const source of sources) {
      expect(source).toHaveAttribute('media', '(prefers-color-scheme: dark)')
    }
  })
})

describe('自媒体图标', () => {
  const dir = join(import.meta.dirname, 'icons')
  const files = readdirSync(dir).filter((name) => name.endsWith('.svg'))
  const read = (name: string) => readFileSync(join(dir, name), 'utf8')

  it('照片不带元数据：图标只有图形，没有脚本、元数据和外部引用', () => {
    expect(files).toHaveLength(12)
    for (const name of files) {
      expect(read(name), name).not.toMatch(
        /<(script|style|metadata|image|foreignObject)|href=|data:|currentColor| on\w+=/,
      )
    }
  })

  it('外观与小屏可访问：深色下每个平台图标与方格底色的对比度 ≥ 3:1', () => {
    const tokens = readFileSync(join(import.meta.dirname, '../../../styles/tokens.css'), 'utf8')
    const tile = parseColor(readTokens(tokens, 'dark')['surface-warm'])
    for (const { id, icon, darkIcon } of visiblePlatforms(ALL)) {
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
