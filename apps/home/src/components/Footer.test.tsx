import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../lib/i18n'
import { Footer } from './Footer'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('主页内容与个人介绍', () => {
  it.each([
    ['zh-CN', '用户协议', '隐私政策', '回到顶部'],
    ['en-US', 'Terms of Service', 'Privacy Policy', 'Back to top'],
  ])('主页内容与个人介绍 / 页脚（%s）', (language, terms, privacy, top) => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
    vi.useFakeTimers({ now: new Date(2027, 0, 1) })
    render(
      <I18nProvider>
        <Footer />
      </I18nProvider>,
    )
    const footer = within(screen.getByRole('contentinfo'))
    expect(footer.getByText('© 2027 curryxu')).toBeInTheDocument()
    expect(footer.getByRole('link', { name: terms })).toHaveAttribute('href', '/legal/terms')
    expect(footer.getByRole('link', { name: privacy })).toHaveAttribute('href', '/legal/privacy')
    expect(footer.getByRole('link', { name: top })).toHaveAttribute('href', '#top')
  })
})
