import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import icon from '../../components/app-icon.png'
import { I18nProvider } from '../../lib/i18n'
import { SiteLinks } from './SiteLinks'

describe('账号页的站点入口：图标', () => {
  it.each([false, true])('两格用同一张装饰图，链接名字只有标题和说明（停用 %s）', (disabled) => {
    render(
      <I18nProvider>
        <SiteLinks disabled={disabled} />
      </I18nProvider>,
    )
    const tiles = screen.getAllByRole('link')
    expect(tiles).toHaveLength(2)
    for (const tile of tiles) {
      const [image, text] = tile.children
      expect(image.tagName).toBe('IMG')
      expect(image).toHaveAttribute('src', icon)
      expect(image).toHaveAttribute('alt', '')
      // 名字里不能多出图标带来的字
      expect(tile).toHaveAccessibleName(text.textContent ?? '')
      expect(image.className).toBe(tiles[0].children[0].className)
    }
  })
})
