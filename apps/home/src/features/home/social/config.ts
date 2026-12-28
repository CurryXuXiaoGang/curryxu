import type { PlatformId } from './platforms'
import wechatQr from './wechat-qr.png'

export type SocialConfig = Partial<
  Record<Exclude<PlatformId, 'wechat'>, { url: string; handle?: string }>
> & {
  wechat?: {
    /** 图片要自带白底和留白区（静区）：深色模式下弹窗是深色的，透明底扫不出来 */
    qr: string
    handle?: string
  }
}

/**
 * 各平台的链接（只认 https://）、账号名和公众号二维码图片地址。
 * 没填的平台不显示，一个都没填时首页不出现这一段。
 */
export const defaults: SocialConfig = {
  douyin: {
    url: 'https://www.douyin.com/user/MS4wLjABAAAAtZkLGJqBIAvTzsKUoFxxIDqleDRl93eauRTDgx61ihJnneVJM3TVSZ1qENP-dxQQ',
  },
  xiaohongshu: { url: 'https://www.xiaohongshu.com/user/profile/69168574000000003202bcc3' },
  facebook: { url: 'https://www.facebook.com/profile.php?id=61597215337189' },
  instagram: { url: 'https://www.instagram.com/curry.xuxiaogang/' },
  telegram: { url: 'https://t.me/curryxu' },
  x: { url: 'https://x.com/CurryXuXiaoGang' },
  youtube: { url: 'https://www.youtube.com/channel/UCSstJCw0XpIyArLLf7IC60w' },
  wechat: { qr: wechatQr, handle: '小刚AI搭子' },
}

// 只给端到端测试的构建用；infra/release-web.sh 发布前会清掉它
const fixture: string | undefined = import.meta.env.VITE_SOCIAL_FIXTURE

export const socialConfig: SocialConfig = fixture ? (JSON.parse(fixture) as SocialConfig) : defaults
