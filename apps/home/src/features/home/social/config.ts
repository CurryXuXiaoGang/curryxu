import type { PlatformId } from './platforms'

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
export const defaults: SocialConfig = {}

// 只给端到端测试的构建用；infra/release-web.sh 发布前会清掉它
const fixture: string | undefined = import.meta.env.VITE_SOCIAL_FIXTURE

export const socialConfig: SocialConfig = fixture ? (JSON.parse(fixture) as SocialConfig) : defaults
