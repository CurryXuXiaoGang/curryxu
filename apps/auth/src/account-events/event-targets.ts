// 账号事件发给谁：地址取哪个站、路径、令牌受众。注销时按这里的键各记一条
export const EVENT_TARGETS = {
  mysecretary: {
    origin: 'secretaryOrigin',
    path: '/api/internal/account-events',
    audience: 'mysecretary-events',
  },
  blog: {
    origin: 'blogOrigin',
    path: '/api/v1/internal/account-events',
    audience: 'blog-events',
  },
} as const

export function findEventTarget(target: string) {
  // 只认表自己的键：库里的值可能撞上 constructor 之类的原型属性
  return Object.hasOwn(EVENT_TARGETS, target)
    ? EVENT_TARGETS[target as keyof typeof EVENT_TARGETS]
    : undefined
}
