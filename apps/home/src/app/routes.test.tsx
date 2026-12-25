import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { routes } from './routes'

function open(path: string) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US'])
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  document.documentElement.lang = 'zh-CN'
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />)
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('页面语言跟随浏览器', () => {
  it.each(['/login', '/register', '/forgot-password', '/account'])(
    '英文浏览器：%s 的 lang 与跳过链接是英文',
    (path) => {
      open(path)
      expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
      expect(document.documentElement.lang).toBe('en')
    },
  )

  it.each([
    ['/legal/terms', 'Terms of Service'],
    ['/legal/privacy', 'Privacy Policy'],
  ])('英文浏览器：%s 是英文页面', async (path, title) => {
    open(path)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Skip to content' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
  })

  it('主页固定中文：英文浏览器不改 lang', () => {
    open('/')
    expect(screen.getByRole('link', { name: '跳到正文' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('zh-CN')
  })
})
