import type { Lang } from '../../../lib/i18n'
import type { SocialConfig } from './config'
import douyinDark from './icons/douyin-dark.svg'
import douyin from './icons/douyin.svg'
import facebook from './icons/facebook.svg'
import instagramDark from './icons/instagram-dark.svg'
import instagram from './icons/instagram.svg'
import reddit from './icons/reddit.svg'
import telegram from './icons/telegram.svg'
import wechatChannels from './icons/wechat-channels.svg'
import wechat from './icons/wechat.svg'
import xDark from './icons/x-dark.svg'
import x from './icons/x.svg'
import xiaohongshu from './icons/xiaohongshu.svg'
import youtube from './icons/youtube.svg'

type Platform = { name: Record<Lang, string>; icon: string; darkIcon?: string }

const same = (name: string) => ({ zh: name, en: name })

// 键的顺序就是页面上的顺序
const PLATFORMS = {
  douyin: { name: { zh: '抖音', en: 'Douyin' }, icon: douyin, darkIcon: douyinDark },
  xiaohongshu: { name: { zh: '小红书', en: 'rednote' }, icon: xiaohongshu },
  facebook: { name: same('Facebook'), icon: facebook },
  instagram: { name: same('Instagram'), icon: instagram, darkIcon: instagramDark },
  telegram: { name: same('Telegram'), icon: telegram },
  x: { name: same('X'), icon: x, darkIcon: xDark },
  reddit: { name: same('Reddit'), icon: reddit },
  youtube: { name: same('YouTube'), icon: youtube },
  'wechat-channels': { name: { zh: '微信视频号', en: 'WeChat Channels' }, icon: wechatChannels },
  wechat: { name: { zh: '微信公众号', en: 'WeChat' }, icon: wechat },
} satisfies Record<string, Platform>

export type PlatformId = keyof typeof PLATFORMS

export type VisiblePlatform = Platform & {
  id: PlatformId
  url?: string
  qr?: string
  handle?: string
}

/** 配置了 https 链接（视频号与公众号为二维码）的平台，按固定顺序 */
export function visiblePlatforms(config: SocialConfig): VisiblePlatform[] {
  return (Object.keys(PLATFORMS) as PlatformId[]).flatMap((id): VisiblePlatform[] => {
    const platform = { id, ...PLATFORMS[id] }
    if (id === 'wechat' || id === 'wechat-channels') {
      const entry = config[id]
      return entry?.qr ? [{ ...platform, qr: entry.qr, handle: entry.handle }] : []
    }
    const entry = config[id]
    return entry?.url.startsWith('https://')
      ? [{ ...platform, url: entry.url, handle: entry.handle }]
      : []
  })
}
