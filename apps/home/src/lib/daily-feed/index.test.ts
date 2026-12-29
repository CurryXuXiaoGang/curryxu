import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadDigest, loadIndex, todayInShanghai } from './index.ts'

const DATE = '2026-12-27'

const day = {
  version: 1,
  date: DATE,
  publishedAt: '2026-12-27T08:00:00+08:00',
  sections: { rss: 'a', github: 'b', hackernews: 'c', insights: 'd' },
}

function respond(body: unknown, status = 200) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  const fetchMock = vi.fn<typeof fetch>(async () => new Response(text, { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// 只有 abort 能让它结束，和没有回应的网络请求一样
function hang() {
  const fetchMock = vi.fn<typeof fetch>(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal
        if (signal?.aborted) reject(signal.reason)
        signal?.addEventListener('abort', () => reject(signal.reason))
      }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// 响应头马上到、正文永远读不完
function stallBody() {
  const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
    const body = new ReadableStream({
      start(stream) {
        const signal = init?.signal
        signal?.addEventListener('abort', () => stream.error(signal.reason))
      },
    })
    return new Response(body)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('更新与撤下的生效时间 / 数据文件没带缓存头', () => {
  const options = { credentials: 'omit', cache: 'no-cache' }

  it('reads the date list without credentials and revalidates', async () => {
    const fetchMock = respond({ version: 1, dates: [] })
    await loadIndex()
    expect(fetchMock).toHaveBeenCalledWith('/daily/index.json', expect.objectContaining(options))
  })

  it('reads a day file without credentials and revalidates', async () => {
    const fetchMock = respond(day)
    await loadDigest(DATE)
    expect(fetchMock).toHaveBeenCalledWith(`/daily/${DATE}.json`, expect.objectContaining(options))
  })
})

describe('翻看往期 / 同一天重发', () => {
  it('lists each date once, newest first', async () => {
    respond({ version: 1, dates: ['2026-12-26', '2026-12-27', '2026-12-26'] })
    await expect(loadIndex()).resolves.toEqual(['2026-12-27', '2026-12-26'])
  })
})

describe('加载与读取失败 / 内容无法识别', () => {
  it.each([
    ['status 403', { version: 1, dates: [] }, 403],
    ['status 500', { version: 1, dates: [] }, 500],
    ['an HTML body', '<!doctype html><title>x</title>', 200],
    ['a null body', null, 200],
    ['version 2', { version: 2, dates: [] }, 200],
    ['dates that are not a list', { version: 1, dates: DATE }, 200],
    ['a date that is not YYYY-MM-DD', { version: 1, dates: [DATE, '12-26'] }, 200],
  ])('rejects an index with %s', async (_name, body, status) => {
    respond(body, status)
    await expect(loadIndex()).rejects.toThrow()
  })

  it.each([
    ['status 500', day, 500],
    ['an HTML body', '<!doctype html><title>x</title>', 200],
    ['a null body', null, 200],
    ['version 2', { ...day, version: 2 }, 200],
    ['a numeric section', { ...day, sections: { rss: 1 } }, 200],
    ['no sections', { ...day, sections: undefined }, 200],
    ['no publishedAt', { ...day, publishedAt: undefined }, 200],
    ['a date other than the requested one', { ...day, date: '2026-12-26' }, 200],
  ])('rejects a day file with %s', async (_name, body, status) => {
    respond(body, status)
    await expect(loadDigest(DATE)).rejects.toThrow()
  })
})

describe('缺期与当天未发布 / 指定日期没有早报', () => {
  it.each([403, 404])('returns null for status %i', async (status) => {
    respond('<Error/>', status)
    await expect(loadDigest(DATE)).resolves.toBeNull()
  })
})

describe('早报内容与版式 / 某部分为空', () => {
  it('returns the date and every section', async () => {
    respond(day)
    await expect(loadDigest(DATE)).resolves.toEqual({ date: DATE, sections: day.sections })
  })

  it('omits empty and missing sections', async () => {
    respond({ ...day, sections: { rss: 'a', github: '' } })
    await expect(loadDigest(DATE)).resolves.toStrictEqual({ date: DATE, sections: { rss: 'a' } })
  })
})

describe('加载与读取失败 / 读取慢', () => {
  it.each([
    ['the date list', () => loadIndex()],
    ['a day file', () => loadDigest(DATE)],
  ])('gives up on %s after 15 seconds', async (_name, load) => {
    vi.useFakeTimers()
    hang()
    const settled = vi.fn()
    load().then(settled, settled)

    await vi.advanceTimersByTimeAsync(14999)
    expect(settled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toHaveBeenCalledWith(expect.any(Error))
  })

  it.each([
    ['the date list', () => loadIndex()],
    ['a day file', () => loadDigest(DATE)],
  ])('gives up on a stalled body of %s after 15 seconds', async (_name, load) => {
    vi.useFakeTimers()
    stallBody()
    const settled = vi.fn()
    load().then(settled, settled)

    await vi.advanceTimersByTimeAsync(14999)
    expect(settled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toHaveBeenCalledWith(expect.any(Error))
  })

  it('rejects when the caller aborts while the body is being read', async () => {
    vi.useFakeTimers()
    stallBody()
    const controller = new AbortController()
    const settled = vi.fn()
    loadIndex(controller.signal).then(settled, settled)
    await vi.advanceTimersByTimeAsync(0)

    controller.abort()
    await vi.advanceTimersByTimeAsync(0)
    expect(settled).toHaveBeenCalledWith(expect.any(Error))
  })

  it('leaves no timer behind once the response is read', async () => {
    vi.useFakeTimers()
    respond(day)
    await loadDigest(DATE)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('rejects when the caller aborts', async () => {
    hang()
    const controller = new AbortController()
    const pending = loadIndex(controller.signal)
    controller.abort()
    await expect(pending).rejects.toThrow()
  })

  it('rejects when the caller had already aborted', async () => {
    hang()
    await expect(loadDigest(DATE, AbortSignal.abort())).rejects.toThrow()
  })
})

describe('缺期与当天未发布 / 当天还没有', () => {
  it('takes the calendar date in Asia/Shanghai', () => {
    expect(todayInShanghai(new Date('2026-12-27T15:59:59Z'))).toBe('2026-12-27')
    expect(todayInShanghai(new Date('2026-12-27T16:00:00Z'))).toBe('2026-12-28')
  })
})
