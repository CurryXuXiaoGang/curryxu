// 子站的回复当外部输入看：只按约定挑字段重新拼一份，任何一处不合格整块不要
const LIST_LIMIT = 50
const TEXT_LIMIT = 200
const ISO_INSTANT = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/
const ISO_DATE = /^\d{4}-\d\d-\d\d$/

class Invalid extends Error {}

export type Fields = Record<string, unknown>

export function must<T>(ok: boolean, value: unknown): T {
  if (!ok) throw new Invalid()
  return value as T
}

export const object = (value: unknown): Fields =>
  must(typeof value === 'object' && value !== null && !Array.isArray(value), value)

export function text(value: unknown): string {
  const full = must<string>(typeof value === 'string', value)
  // 按码点截，代理对不会被切成两半
  return full.length <= TEXT_LIMIT ? full : [...full].slice(0, TEXT_LIMIT).join('')
}

export const count = (value: unknown): number =>
  must(Number.isSafeInteger(value) && (value as number) >= 0, value)

export function within(value: unknown, min: number, max: number): number {
  const found = count(value)
  return must(found >= min && found <= max, found)
}

export const flag = (value: unknown): boolean => must(typeof value === 'boolean', value)

export function instant(value: unknown): string {
  return must(
    typeof value === 'string' && ISO_INSTANT.test(value) && !Number.isNaN(Date.parse(value)),
    value,
  )
}

// 2 月 30 日这种会被 Date 顺延到下个月，转回来对不上就是不存在的日子
export function date(value: unknown): string {
  const ok =
    typeof value === 'string' &&
    ISO_DATE.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
  return must(ok, value)
}

export const array = (value: unknown): unknown[] => must(Array.isArray(value), value)

// 超过上限的部分不看
export const values = <T>(value: unknown, item: (entry: unknown) => T, limit = LIST_LIMIT): T[] =>
  array(value).slice(0, limit).map(item)

export const list = <T>(value: unknown, item: (fields: Fields) => T, limit = LIST_LIMIT): T[] =>
  values(value, (entry) => item(object(entry)), limit)

export function parser<T>(read: (fields: Fields) => T) {
  return (body: unknown): T | null => {
    try {
      return read(object(body))
    } catch (error) {
      if (error instanceof Invalid) return null
      throw error
    }
  }
}
