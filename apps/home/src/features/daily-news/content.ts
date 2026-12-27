import type { SectionKey } from '../../lib/daily-feed'
import type { Lang } from '../../lib/i18n'

type Content = {
  intro: string
  aiNotice: string
  sections: Record<SectionKey, string>
  /** 页末一句：链接前后的文字 */
  builtOn: [before: string, after: string]
  loading: string
  loadFailed: string
  empty: string
  previous: string
  next: string
  pastIssues: string
  todayPending: string
  missing: string
  readLatest: string
}

export const content: Record<Lang, Content> = {
  zh: {
    intro: '每天从 300 多个来源里，用 AI 挑出最值得看的几条。',
    aiNotice: '内容由 AI 生成，请以原文为准。',
    sections: {
      rss: '重点新闻',
      github: 'GitHub 趋势',
      hackernews: 'Hacker News 热议',
      insights: '今日洞察',
    },
    builtOn: ['基于开源项目 ', '。'],
    loading: '加载中…',
    loadFailed: '早报没有读取到',
    empty: '还没有早报',
    previous: '上一期',
    next: '下一期',
    pastIssues: '往期',
    todayPending: '今天的早报还没发布',
    missing: '这一天没有早报',
    readLatest: '查看最新一期',
  },
  en: {
    intro: 'Every day, AI picks the few most worth reading from more than 300 sources.',
    aiNotice: 'AI-generated content. Check the original sources.',
    sections: {
      rss: 'Top stories',
      github: 'GitHub trending',
      hackernews: 'Hacker News',
      insights: 'Insights',
    },
    builtOn: ['Built on the open-source project ', '.'],
    loading: 'Loading…',
    loadFailed: "Couldn't load the digest.",
    empty: 'No digests yet.',
    previous: 'Previous issue',
    next: 'Next issue',
    pastIssues: 'Past issues',
    todayPending: "Today's digest isn't out yet.",
    missing: 'There is no digest for this date.',
    readLatest: 'Read the latest issue',
  },
}
