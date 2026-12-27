import { describe, expect, it, vi } from 'vitest'
import { avatarText, formatDay } from './profile'

const FAMILY = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'

describe('账号页名片', () => {
  it.each([
    ['中文昵称', '小明', 'a@example.com', '小'],
    ['表情开头', `${FAMILY}一家`, 'a@example.com', FAMILY],
    ['拉丁字母大写', 'curry', 'a@example.com', 'C'],
    ['带重音的拉丁字母', 'e\u0301mile', 'a@example.com', 'E\u0301'],
    ['非拉丁字母不改', 'αλφα', 'a@example.com', 'α'],
    ['没有昵称', null, 'alice@example.com', 'A'],
  ])('账号页名片 / %s：头像文字', (_, nickname, email, expected) => {
    expect(avatarText(nickname, email)).toBe(expected)
  })

  it.each([
    ['2026-12-25T17:00:00Z', '2026-12-26'],
    ['2026-12-25T15:59:59Z', '2026-12-25'],
    ['2027-01-04T16:00:00Z', '2027-01-05'],
  ])('账号页名片 / 中文昵称：%s 按 Asia/Shanghai 是 %s', (iso, day) => {
    expect(formatDay(iso)).toBe(day)
  })

  it('账号页名片：没有 Intl.Segmenter 的旧浏览器照常启动，头像取第一个码点', async () => {
    const segmenter = Intl.Segmenter
    Reflect.deleteProperty(Intl, 'Segmenter')
    vi.resetModules()
    try {
      const old = await import('./profile')
      expect(old.avatarText('curry', 'a@example.com')).toBe('C')
      expect(old.avatarText('\u{1F600}x', 'a@example.com')).toBe('\u{1F600}')
      expect(old.avatarText(null, '')).toBe('')
    } finally {
      Object.defineProperty(Intl, 'Segmenter', {
        value: segmenter,
        configurable: true,
        writable: true,
      })
    }
  })
})
