// 假登录服务：只有网页形态（不读 X-Client），行为照登录接口约定 §3、§6、§7、§11
import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Origins } from '../../../src/lib/config/origins.ts'
import { ApiError, createState, type LegalKind, type Mail, type Stats } from './state.ts'

type State = ReturnType<typeof createState>
type Lang = 'zh' | 'en'
type Fault = {
  /** 2xx 表示只延迟，等完照常处理 */
  status: number
  message?: string
  delayMs?: number
  /** 只用于 2xx：照常处理完，扣住答复这么久再发 */
  holdMs?: number
  /** 只用于 429，缺省 60 */
  retryAfterSeconds?: number
}
type RecordedRequest = { op: string; body: unknown; headers: Record<string, string> }
type Reply = { status: number; body: object; cookies?: string[] }
/** 声明了 JSON 但解析不了 */
const BAD_JSON = Symbol('bad json')

type Call = {
  state: State
  body: Record<string, unknown>
  token: string | undefined
  lang: Lang
  ip: string
  query: URLSearchParams
}

export type FakeAuth = ReturnType<typeof createFakeAuth>

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return BAD_JSON
  }
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  // 和真服务一样，没有声明 JSON 就不解析
  if (!req.headers['content-type']?.startsWith('application/json')) return null
  return parseJson(Buffer.concat(chunks).toString('utf8'))
}

function readCookie(req: IncomingMessage, name: string): string | undefined {
  for (const pair of (req.headers.cookie ?? '').split(';')) {
    const [key, value] = pair.trim().split('=')
    if (key === name) return value
  }
  return undefined
}

export function createFakeAuth(o: {
  origins: Origins
  cookieDomain: string | null
  secure: boolean
  now?: () => number
  /** 「发出」验证码邮件时调用，命令行模式用它打印验证码 */
  onMail?: (mail: Mail) => void
}) {
  const { home, secretary, blog } = o.origins
  const newState = () => createState(o.now ?? Date.now, o.onMail)
  const secure = o.secure ? ' Secure;' : ''
  const domain = o.cookieDomain ? ` Domain=${o.cookieDomain};` : ''
  const accessCookie = (value: string, maxAge: number) =>
    `cx_access=${value};${domain} Path=/; HttpOnly;${secure} SameSite=Lax; Max-Age=${maxAge}`
  const refreshCookie = (value: string, maxAge: number) =>
    `cx_refresh=${value}; Path=/api/auth; HttpOnly;${secure} SameSite=Strict; Max-Age=${maxAge}`
  // 页面不看内容，用随机串代替 JWT
  const newAccess = () => accessCookie(randomBytes(32).toString('base64url'), 900)
  const newRefresh = (token: string) => refreshCookie(token, 34_560_000)
  const clearedAccess = accessCookie('', 0)
  const cleared = [clearedAccess, refreshCookie('', 0)]

  const success = (cookies?: string[]): Reply => ({ status: 200, body: { success: true }, cookies })
  const legal =
    (kind: LegalKind) =>
    ({ state, lang }: Call): Reply => ({ status: 200, body: state.legalDocument(kind, lang) })

  const reads: Record<string, (call: Call) => Reply> = {
    'auth/session': ({ state, token }) => {
      const body = state.session(token)
      // 和真服务一样：没带 Cookie 时不清，免得晚到的答复清掉刚登录下发的
      const stale = token && body.status === 'anonymous'
      return { status: 200, body, cookies: stale ? cleared : undefined }
    },
    'auth/admin/todo': ({ state, token }) => state.adminTodo(token),
    'auth/admin/overview': ({ state, token, query }) =>
      state.adminOverview(token, Number(query.get('days') ?? 30)),
    'auth/admin/users': ({ state, token }) => state.adminUsers(token),
    'auth/totp': ({ state, token }) => ({ status: 200, body: state.totpStatus(token) }),
    'legal/version': ({ state }) => ({ status: 200, body: state.legalVersions() }),
    'legal/terms': legal('terms'),
    'legal/privacy': legal('privacy'),
  }

  // 成功的状态码故意有 200 也有 201：约定要求客户端不写死
  const writes: Record<
    string,
    { origins: string[]; cors?: true; limited?: true; run: (call: Call) => Reply }
  > = {
    'auth/admin/user': {
      origins: [home],
      run: ({ state, token }) => state.adminUser(token),
    },
    'auth/email/send-code': {
      origins: [home],
      limited: true,
      run: ({ state, body }) => ({ status: 200, body: state.sendCode(body) }),
    },
    'auth/register': {
      origins: [home],
      limited: true,
      run: ({ state, body }) => {
        const { token, status } = state.register(body)
        return { status: 201, body: { status }, cookies: [newAccess(), newRefresh(token)] }
      },
    },
    'auth/login': {
      origins: [home],
      limited: true,
      run: ({ state, body }) => {
        const { token, status } = state.login(body)
        const cookies = [status === 'active' ? newAccess() : clearedAccess, newRefresh(token)]
        return { status: 200, body: { status }, cookies }
      },
    },
    'auth/password/reset': {
      origins: [home],
      limited: true,
      run: ({ state, body }) => {
        state.resetPassword(body)
        return success()
      },
    },
    'auth/terms/agree': {
      origins: [home],
      run: ({ state, token, body }) => {
        state.agreeTerms(token, body.version)
        return success()
      },
    },
    'auth/nickname': {
      origins: [home],
      run: ({ state, token, body }) => ({ status: 200, body: state.setNickname(token, body) }),
    },
    'auth/language': {
      origins: [home],
      run: ({ state, token, body }) => ({ status: 200, body: state.setLanguage(token, body) }),
    },
    'auth/totp/setup': {
      origins: [home],
      limited: true,
      run: ({ state, token, body }) => ({ status: 200, body: state.totpSetup(token, body) }),
    },
    'auth/totp/enable': {
      origins: [home],
      limited: true,
      run: ({ state, token, body }) => ({ status: 200, body: state.totpEnable(token, body) }),
    },
    'auth/totp/disable': {
      origins: [home],
      limited: true,
      run: ({ state, token, body }) => {
        state.totpDisable(token, body)
        return success()
      },
    },
    'auth/totp/recovery-codes': {
      origins: [home],
      limited: true,
      run: ({ state, token, body }) => ({ status: 200, body: state.totpRegenerate(token, body) }),
    },
    'auth/refresh': {
      origins: [home, secretary, blog],
      cors: true,
      run: ({ state, token }) => {
        state.refresh(token)
        return success([newAccess()])
      },
    },
    'auth/logout': {
      origins: [home, secretary, blog],
      cors: true,
      run: ({ state, token }) => {
        state.logout(token)
        return success(cleared)
      },
    },
    'auth/account/delete': {
      origins: [home, secretary],
      cors: true,
      run: ({ state, token }) => {
        state.deleteAccount(token)
        return success(cleared)
      },
    },
  }

  let state = newState()
  let faults: { op: string; fault: Fault; left: number }[] = []
  const requests: RecordedRequest[] = []

  function send(res: ServerResponse, { status, body, cookies = [] }: Reply) {
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'set-cookie': cookies,
    })
    res.end(JSON.stringify(body))
  }

  function takeFault(op: string): Fault | undefined {
    const entry = faults.find((f) => f.op === op && f.left > 0)
    if (entry) entry.left--
    return entry?.fault
  }

  function errorReply(error: ApiError, call: Call): Reply {
    const { status, retryAfterSeconds, mfaRequired } = error
    // 会话失效时两个 Cookie 都清；没同意新协议时会话还在，只清 cx_access；密码错误都不清
    let cookies: string[] | undefined
    if (error.key === 'sessionExpired') cookies = cleared
    else if (error.key === 'refreshNeedsTerms') cookies = [clearedAccess]
    return {
      status,
      body: { statusCode: status, message: error.text(call.lang), retryAfterSeconds, mfaRequired },
      cookies,
    }
  }

  async function respond(req: IncomingMessage, res: ServerResponse) {
    const op = (req.url ?? '').split('?')[0].replace(/^\/api\//, '')
    const { origin = '' } = req.headers
    const write = Object.hasOwn(writes, op) ? writes[op] : undefined
    const allowed = write?.origins.includes(origin) ?? false
    if (write?.cors && allowed) {
      res.setHeader('access-control-allow-origin', origin)
      res.setHeader('access-control-allow-credentials', 'true')
      res.setHeader('vary', 'Origin')
    }
    if (req.method === 'OPTIONS') {
      if (write?.cors && allowed) {
        res.setHeader('access-control-allow-methods', 'POST')
        res.setHeader('access-control-allow-headers', 'Content-Type')
        res.writeHead(204).end()
      } else {
        res.writeHead(403).end()
      }
      return
    }

    const read = Object.hasOwn(reads, op) ? reads[op] : undefined
    const run = req.method === 'POST' ? write?.run : req.method === 'GET' ? read : undefined
    if (!run) {
      send(res, { status: 404, body: { statusCode: 404, message: 'Not Found' } })
      return
    }

    const received = state
    const parsed = await readBody(req)
    if (received !== state) return void res.destroy()
    const body = parsed === BAD_JSON ? null : parsed
    requests.push({ op, body, headers: req.headers as Record<string, string> })
    const fault = takeFault(op)
    if (fault?.delayMs) {
      await new Promise((resolve) => setTimeout(resolve, fault.delayMs).unref())
      // 等待期间 reset 过：上一个测试的请求不能动新状态
      if (received !== state) return void res.destroy()
    }
    if (fault && fault.status >= 300) {
      const { status, message = 'Injected fault', retryAfterSeconds = 60 } = fault
      const extra = status === 429 ? { retryAfterSeconds } : {}
      send(res, { status, body: { statusCode: status, message, ...extra } })
      return
    }

    // 只看第一项的主语言，不是英文都按中文
    const english = /^en\b/i.test(req.headers['accept-language'] ?? '')
    const call: Call = {
      state,
      body: typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {},
      token: readCookie(req, 'cx_refresh'),
      lang: english ? 'en' : 'zh',
      ip: req.socket.remoteAddress ?? '',
      query: new URLSearchParams((req.url ?? '').split('?')[1]),
    }
    let reply: Reply
    try {
      if (write && !allowed) throw new ApiError(403, 'forbiddenOrigin')
      // 改昵称、记语言接口里，不是合法 JSON 先于会话返回 400（约定 §3.2）
      if (parsed === BAD_JSON && (op === 'auth/nickname' || op === 'auth/language')) {
        throw new ApiError(400, 'badRequest')
      }
      if (write?.limited) state.countRequest(call.ip)
      reply = run(call)
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      reply = errorReply(error, call)
    }
    if (fault?.holdMs) {
      await new Promise((resolve) => setTimeout(resolve, fault.holdMs).unref())
      if (received !== state) return void res.destroy()
    }
    send(res, reply)
  }

  return {
    handle(req: IncomingMessage, res: ServerResponse): void {
      respond(req, res).catch((error: unknown) => {
        // 浏览器中途离开也会到这里，断开即可；真的写错了要看得见
        if (!res.destroyed) console.error(error)
        res.destroy()
      })
    },
    seedUser: (user: Parameters<State['seedUser']>[0]) => state.seedUser(user),
    codeFor: (...args: Parameters<State['codeFor']>) => state.codeFor(...args),
    setTermsVersion: (version: string) => state.setTermsVersion(version),
    setTodo: (todo: object) => state.setTodo(todo),
    setStats: (stats: Stats) => state.setStats(stats),
    forgetSecondFactor: () => state.forgetSecondFactor(),
    setLegalHtml: (kind: LegalKind, html: string) => state.setLegalHtml(kind, html),
    /** 让接下来 times 次请求出故障，缺省 1 次 */
    fault(op: string, fault: Fault, times = 1) {
      faults.push({ op, fault, left: times })
    },
    requests,
    reset() {
      state = newState()
      faults = []
      requests.length = 0
    },
  }
}
