import type { SocialConfig } from '../../src/features/home/social/config.ts'

/** 端到端构建用的假链接，与线上是同样九个平台 */
export const SOCIAL_FIXTURE: SocialConfig = {
  douyin: { url: 'https://example.com/douyin' },
  xiaohongshu: { url: 'https://example.com/xiaohongshu' },
  facebook: { url: 'https://example.com/facebook' },
  instagram: { url: 'https://example.com/instagram' },
  telegram: { url: 'https://example.com/telegram' },
  x: { url: 'https://example.com/x' },
  youtube: { url: 'https://example.com/youtube', handle: '@example' },
  // 图片不在构建产物里，打开二维码的用例用 page.route 应答
  'wechat-channels': { qr: '/fixture-channels.png', handle: '小刚AI搭子' },
  wechat: { qr: '/fixture-qr.png', handle: '小刚AI搭子' },
}
