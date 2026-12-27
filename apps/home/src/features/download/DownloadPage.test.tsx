import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { SwitchLang } from '../../lib/i18n/testing'
import { DownloadPage } from '.'

const APK =
  'https://github.com/CurryXuXiaoGang/mysecretary/releases/latest/download/mysecretary.apk'
const WEB = 'https://mysecretary.curryxu.com'

function open(language = 'zh-CN') {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language])
  return render(
    <I18nProvider>
      <SwitchLang to="en" />
      <DownloadPage />
    </I18nProvider>,
  )
}

const steps = () => within(screen.getByRole('list', { name: /怎么安装|How to install/ }))

afterEach(() => {
  vi.restoreAllMocks()
})

describe('下载页内容', () => {
  it('下载页内容 / 两个去处', () => {
    const { container } = open()
    expect(screen.getByRole('heading', { level: 1, name: '我的秘书' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '下载 Android 安装包' })).toHaveAttribute('href', APK)
    expect(screen.getByRole('link', { name: '打开网页版' })).toHaveAttribute('href', WEB)
    expect(steps().getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText('用说话就能管日程的 AI 秘书')).toBeInTheDocument()
    expect(screen.getByText(/Android 8\.0 及以上/)).toBeInTheDocument()
    expect(container.querySelector('img')).toHaveAttribute('alt', '')
  })

  it('下载页内容 / 非 Android 设备', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    )
    open()
    expect(screen.getByText('iPhone 和电脑可以用网页版。')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '下载 Android 安装包' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '打开网页版' })).toBeInTheDocument()
  })

  it('下载页内容：切换成英文后整页是英文，地址不变', async () => {
    const { container } = open()
    await userEvent.click(screen.getByRole('button', { name: '切换到 en' }))
    expect(screen.getByRole('heading', { level: 1, name: 'mysecretary' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download for Android' })).toHaveAttribute('href', APK)
    expect(screen.getByRole('link', { name: 'Open the web app' })).toHaveAttribute('href', WEB)
    expect(steps().getAllByRole('listitem')).toHaveLength(3)
    expect(container.textContent?.replace('切换到 en', '')).not.toMatch(/\p{Script=Han}/u)
  })

  it('下载页内容：应用图标不带元数据', () => {
    const png = readFileSync(join(import.meta.dirname, '../../components/app-icon.png'))
    const chunks: string[] = []
    for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) {
      chunks.push(png.toString('latin1', at + 4, at + 8))
    }
    expect(chunks).toContain('IDAT')
    for (const name of ['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']) expect(chunks).not.toContain(name)
  })
})
