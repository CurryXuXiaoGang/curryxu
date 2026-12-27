// 用到时才建：旧版 Safari 没有 Intl.Segmenter，在模块顶层 new 会让整个应用打不开
let graphemes: Intl.Segmenter | undefined

function firstGrapheme(text: string): string {
  // 旧浏览器退回第一个码点：组合表情会只剩前一个
  if (!Intl.Segmenter) return Array.from(text)[0] ?? ''
  graphemes ??= new Intl.Segmenter()
  return graphemes.segment(text).containing(0)?.segment ?? ''
}

/** 头像里的字：昵称（没有就用邮箱）的第一个字素，表情组合算一个 */
export function avatarText(nickname: string | null, email: string): string {
  const first = firstGrapheme(nickname || email)
  return /^\p{Script=Latin}/u.test(first) ? first.toUpperCase() : first
}

const shanghai = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** YYYY-MM-DD。按字段拼，不依赖某个区域设置的输出格式 */
export function formatDay(iso: string): string {
  const parts = Object.fromEntries(
    shanghai.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]),
  )
  return `${parts.year}-${parts.month}-${parts.day}`
}
