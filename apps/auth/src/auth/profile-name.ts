export const PROFILE_NAME_MAX = 20

// 控制字符（含换行、制表）和行/段分隔符：昵称会进访问令牌并显示在各站的一行里，不允许
const FORBIDDEN = /[\p{Cc}\p{Zl}\p{Zp}]/u

// 合格返回去掉首尾空白后的名字，不合格返回 null；不截断
export function parseProfileName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const name = raw.trim()
  const length = [...name].length
  if (length < 1 || length > PROFILE_NAME_MAX) return null
  if (FORBIDDEN.test(name)) return null
  return name
}
