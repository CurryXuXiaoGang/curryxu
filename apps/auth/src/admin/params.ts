// 三个接口的参数。不合格一律 null；重复给的查询参数是数组，也不收
export type Days = 7 | 30 | 90

const DAYS: Record<string, Days> = { '7': 7, '30': 30, '90': 90 }
const PAGE = /^[1-9]\d{0,5}$/
const ACCOUNT_ID = /^[1-9]\d{0,18}$/

export function parseDays(raw: unknown): Days | null {
  if (raw === undefined) return 30
  return typeof raw === 'string' && Object.hasOwn(DAYS, raw) ? DAYS[raw] : null
}

export function parsePage(raw: unknown): number | null {
  if (raw === undefined) return 1
  return typeof raw === 'string' && PAGE.test(raw) ? Number(raw) : null
}

export function parseAccountId(raw: unknown): string | null {
  return typeof raw === 'string' && ACCOUNT_ID.test(raw) ? raw : null
}
