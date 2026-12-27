const graphemes = new Intl.Segmenter()

/** 头像里的字：昵称（没有就用邮箱）的第一个字素，表情组合算一个 */
export function avatarText(nickname: string | null, email: string): string {
  const first = graphemes.segment(nickname || email).containing(0)?.segment ?? ''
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
