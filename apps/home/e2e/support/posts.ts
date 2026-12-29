/** 博客接口返回的一篇文章 */
export const post = (n: number, extra: Record<string, unknown> = {}) => ({
  slug: `p${n}`,
  title: `示例：第 ${n} 篇文章的标题`,
  summary: `示例摘要 ${n}：这里是一两句话的内容提要。`,
  coverImageUrl: null,
  url: `https://blog.curryxu.com/posts/p${n}/`,
  publishedAt: '2026-12-27T17:30:00Z',
  ...extra,
})
