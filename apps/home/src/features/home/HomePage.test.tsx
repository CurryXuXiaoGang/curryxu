import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Shell } from '../../app/Shell'
import { origins } from '../../lib/config/origins'
import { HomePage } from '.'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('主页内容与入口', () => {
  it('主页内容与入口 / 三个入口', () => {
    render(<HomePage />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('curryxu')
    expect(screen.getAllByRole('link')).toHaveLength(3)
    expect(screen.getByRole('link', { name: '博客' })).toHaveAttribute('href', origins.blog)
    expect(screen.getByRole('link', { name: '我的秘书' })).toHaveAttribute(
      'href',
      origins.secretary,
    )
    expect(screen.getByRole('link', { name: '账号' })).toHaveAttribute('href', '/account')
  })
})

describe('主页不需要登录', () => {
  it('主页不需要登录：渲染主页不调用任何接口', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    render(<HomePage />)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(fetchSpy).toHaveBeenCalledTimes(0)
  })
})

describe('外观与小屏可访问', () => {
  it('外观与小屏可访问：外壳有「跳到正文」链接、页眉和正文地标', () => {
    render(
      <Shell>
        <p>正文</p>
      </Shell>,
    )
    expect(screen.getByRole('link', { name: '跳到正文' })).toHaveAttribute('href', '#main')
    expect(screen.getByRole('banner')).toContainElement(
      screen.getByRole('link', { name: 'curryxu' }),
    )
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
    expect(screen.getByRole('main')).toHaveTextContent('正文')
  })
})
