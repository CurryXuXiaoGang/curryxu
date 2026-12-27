// 数据约定见 docs/contracts/daily-digest.md

const SECTION_KEYS = ['rss', 'github', 'hackernews', 'insights'] as const

export type SectionKey = (typeof SECTION_KEYS)[number]
export type Digest = { date: string; sections: Partial<Record<SectionKey, string>> }

const TIMEOUT_MS = 15000
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && DATE_PATTERN.test(value)
}

function unrecognized(path: string): Error {
  return new Error(`unrecognized daily feed data: ${path}`)
}

async function read<T>(
  path: string,
  signal: AbortSignal | undefined,
  handle: (res: Response) => Promise<T>,
): Promise<T> {
  const controller = new AbortController()
  const abort = () => controller.abort(signal?.reason)
  if (signal?.aborted) abort()
  signal?.addEventListener('abort', abort)
  const timer = setTimeout(
    () => controller.abort(new Error(`daily feed timed out: ${path}`)),
    TIMEOUT_MS,
  )
  try {
    // no-cache：撤下和重发不能指望数据文件带了缓存头
    const res = await fetch(path, {
      credentials: 'omit',
      cache: 'no-cache',
      signal: controller.signal,
    })
    // 读正文也算在超时里
    return await handle(res)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

export function loadIndex(signal?: AbortSignal): Promise<string[]> {
  const path = '/daily/index.json'
  return read(path, signal, async (res) => {
    if (res.status !== 200) throw new Error(`${path} returned ${res.status}`)
    const body: unknown = await res.json()
    if (!isRecord(body) || body.version !== 1) throw unrecognized(path)
    const { dates } = body
    if (!Array.isArray(dates) || !dates.every(isDate)) throw unrecognized(path)
    return [...new Set(dates)].sort().reverse()
  })
}

export function loadDigest(date: string, signal?: AbortSignal): Promise<Digest | null> {
  const path = `/daily/${date}.json`
  return read(path, signal, async (res) => {
    // 桶不给 ListBucket，缺文件时返回 403
    if (res.status === 403 || res.status === 404) return null
    if (res.status !== 200) throw new Error(`${path} returned ${res.status}`)
    const body: unknown = await res.json()
    if (
      !isRecord(body) ||
      body.version !== 1 ||
      body.date !== date ||
      typeof body.publishedAt !== 'string' ||
      !isRecord(body.sections)
    ) {
      throw unrecognized(path)
    }
    const sections: Digest['sections'] = {}
    for (const key of SECTION_KEYS) {
      const text = body.sections[key]
      if (text === undefined) continue
      if (typeof text !== 'string') throw unrecognized(path)
      if (text !== '') sections[key] = text
    }
    return { date, sections }
  })
}

export function todayInShanghai(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(now)
}
