import type { Lang } from '../../lib/i18n'

type Content = {
  name: string
  tagline: string
  points: string[]
  download: string
  web: string
  meta: string
  stepsTitle: string
  steps: string[]
  /** 非 Android 设备看的那句，所有设备都显示 */
  other: string
}

export const content: Record<Lang, Content> = {
  zh: {
    name: '我的秘书',
    tagline: '用说话就能管日程的 AI 秘书',
    points: [
      '说一句「明天下午三点开会」，它就排进日历。',
      '说一个年目标，它会拆成每天能做的事。',
      '过期没做完的事，夜里自动挪到后面。',
    ],
    download: '下载 Android 安装包',
    web: '打开网页版',
    meta: 'Android 8.0 及以上 · 约 60 MB · 从 GitHub 下载最新版',
    stepsTitle: '怎么安装',
    steps: [
      '点「下载 Android 安装包」，等它下载完。',
      '打开安装包，按手机提示允许安装。',
      '用邮箱注册 curryxu.com 账号，登录后就能用。',
    ],
    other: 'iPhone 和电脑可以用网页版。',
  },
  en: {
    name: 'mysecretary',
    tagline: 'An AI secretary that runs your schedule by conversation',
    points: [
      'Say “meeting at 3pm tomorrow” and it goes on your calendar.',
      'Give it a yearly goal and it breaks it down into daily tasks.',
      'Anything overdue is moved to a later day overnight.',
    ],
    download: 'Download for Android',
    web: 'Open the web app',
    meta: 'Android 8.0 or later · about 60 MB · latest release on GitHub',
    stepsTitle: 'How to install',
    steps: [
      'Tap “Download for Android” and wait for the file.',
      'Open it, and allow the installation when your phone asks.',
      'Sign up for a curryxu.com account with your email, then sign in.',
    ],
    other: 'On iPhone or a computer, use the web app.',
  },
}
