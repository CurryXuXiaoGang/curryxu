// 问哪个站：地址取哪项配置、接口前缀、令牌受众。受众每个站不同，也与访问令牌、注销通知的不同
export const SITE_TARGETS = {
  secretary: {
    origin: 'secretaryOrigin',
    prefix: '/api/internal/owner/',
    audience: 'mysecretary-owner',
  },
  blog: { origin: 'blogOrigin', prefix: '/api/v1/internal/owner/', audience: 'blog-owner' },
} as const

export type Site = keyof typeof SITE_TARGETS
