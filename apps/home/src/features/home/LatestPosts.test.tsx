import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { LatestPosts } from './LatestPosts'

const post = (n: number, extra: object = {}) => ({
  title: `标题 ${n}`,
  summary: `摘要 ${n}`,
  coverImageUrl: 'https://blog.curryxu.com/cover.png',
  url: `https://blog.curryxu.com/posts/p${n}/`,
  publishedAt: '2026-12-27T17:30:00Z',
  ...extra,
})

function blog(...items: object[]) {
  const fetchSpy = vi.fn(async () => Response.json({ items }))
  vi.stubGlobal('fetch', fetchSpy)
  return fetchSpy
}

function open(preferred = 'zh-CN') {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([preferred])
  return render(
    <I18nProvider>
      <SwitchLang to="en" />
      <LatestPosts />
    </I18nProvider>,
  )
}

const region = (name = '最近的文章') => within(screen.getByRole('region', { name }))
const cards = () => region().findAllByRole('link')

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('最近的文章列表', () => {
  it('三篇：按返回顺序每篇一个格子', async () => {
    blog(post(1), post(2), post(3))
    open()
    const links = await cards()
    expect(links.map((a) => a.getAttribute('href'))).toEqual(
      [1, 2, 3].map((n) => `https://blog.curryxu.com/posts/p${n}/`),
    )
    expect(region().getAllByRole('listitem')).toHaveLength(3)
  })

  it('一篇：只有一个格子，没有占位格子', async () => {
    blog(post(1))
    open()
    expect(await cards()).toHaveLength(1)
    expect(region().getAllByRole('listitem')).toHaveLength(1)
    expect(region().queryByText('文章即将上线')).toBeNull()
  })
})

describe('文章格子内容', () => {
  it('日期与链接：整格是一个链接，在当前标签页打开', async () => {
    blog(post(1))
    open()
    const [link] = await cards()
    const card = within(link)
    expect(card.getByRole('heading', { level: 3, name: '标题 1' })).toBeInTheDocument()
    expect(card.getByText('摘要 1')).toBeInTheDocument()
    expect(card.getByText('2026-12-28').tagName).toBe('TIME')
    expect(link).not.toHaveAttribute('target')
  })

  it('空摘要没有摘要行', async () => {
    blog(post(1, { summary: '' }))
    open()
    const [link] = await cards()
    expect(link.querySelectorAll('p')).toHaveLength(0)
  })

  it('有封面地址或标签文字：没有图片，文字原样显示', async () => {
    blog(post(1, { title: '<b>x</b>' }))
    open()
    const [link] = await cards()
    expect(within(link).getByRole('heading', { name: '<b>x</b>' })).toBeInTheDocument()
    expect(link.querySelector('img, b')).toBeNull()
  })
})

describe('还没有文章', () => {
  it.each([
    ['zh-CN', '最近的文章', '文章即将上线', '第一篇写好后，会出现在这里'],
    ['en-US', 'Latest posts', 'Posts coming soon', 'The first one will show up here'],
  ])('空列表：%s', async (preferred, name, title, hint) => {
    blog()
    open(preferred)
    expect(await region(name).findByText(title)).toBeInTheDocument()
    expect(region(name).getByText(hint)).toBeInTheDocument()
    expect(region(name).queryByRole('link')).toBeNull()
    expect(region(name).queryByRole('button')).toBeNull()
    expect(region(name).queryByRole('alert')).toBeNull()
  })
})
