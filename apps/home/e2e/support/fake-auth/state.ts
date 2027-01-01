// 假登录服务的规则与内存状态，照登录接口约定 §3、§5、§9、§11；不涉及 HTTP
import { randomBytes, randomInt } from 'node:crypto'

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const SESSION_TTL = 30 * DAY
const CODE_TTL = 10 * MINUTE
const CODE_ATTEMPTS = 5
const CODE_COOLDOWN = MINUTE
const CODES_PER_HOUR = 5
const MAILS_PER_DAY = 200
const LOGIN_FAILURES = 5
const LOGIN_LOCK = 15 * MINUTE
const IP_WINDOW = MINUTE
const IP_LIMIT = 10
const DEFAULT_TERMS_VERSION = '2026-12-25'
/** 假服务不算 TOTP，固定认这一个验证码 */
export const TOTP_CODE = '246810'
const TOTP_PENDING = 10 * MINUTE
const TOTP_FAILURES = 10
const TOTP_WINDOW = DAY
const RECOVERY_CODES = 10
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

// 文案与登录服务（沿用「我的秘书」）一样
const MESSAGES = {
  badRequest: { zh: '请求格式不正确', en: 'Invalid request' },
  forbiddenOrigin: { zh: '没有权限', en: 'Not allowed' },
  termsOutdated: {
    zh: '请先阅读并同意最新版用户协议',
    en: 'Please read and agree to the latest Terms of Service.',
  },
  ipLimited: {
    zh: '请求太频繁，请稍后再试',
    en: 'Too many requests. Please try again later.',
  },
  invalidEmail: { zh: '邮箱格式不正确', en: 'Invalid email address' },
  loginFailed: { zh: '邮箱或密码错误', en: 'Incorrect email or password' },
  emailTaken: { zh: '该邮箱已注册', en: 'This email is already registered' },
  locked: {
    zh: '登录失败次数过多，账号已临时锁定，请 {n} 分钟后再试',
    en: 'Too many failed attempts. Your account is temporarily locked. Try again in {n} minutes.',
  },
  sessionExpired: {
    zh: 'refresh token 已过期，请重新登录',
    en: 'Your session has expired. Please log in again.',
  },
  // 续期时需要重新确认协议：真实服务给同一句话，但只清 cx_access
  refreshNeedsTerms: {
    zh: 'refresh token 已过期，请重新登录',
    en: 'Your session has expired. Please log in again.',
  },
  codeInvalid: {
    zh: '验证码错误或已过期',
    en: 'The verification code is incorrect or has expired.',
  },
  codeTooFrequent: {
    zh: '发送太频繁，请 {n} 秒后再试',
    en: "You're requesting codes too fast. Try again in {n} seconds.",
  },
  codeTooMany: {
    zh: '该邮箱发送验证码次数过多，请稍后再试',
    en: 'Too many codes have been sent to this email. Please try again later.',
  },
  mailFailed: {
    zh: '邮件发送失败，请稍后重试',
    en: "Couldn't send the email. Please try again later.",
  },
  passwordTooShort: {
    zh: '密码至少需要 8 位',
    en: 'Password must be at least 8 characters',
  },
  passwordTooLong: { zh: '密码最多 64 位', en: 'Password can be at most 64 characters' },
  passwordNeedsBoth: {
    zh: '密码需要同时包含字母和数字',
    en: 'Password needs both letters and numbers',
  },
  passwordWrong: { zh: '密码错误', en: 'Wrong password' },
  totpRejected: { zh: '验证码错误或已用过', en: 'That code is wrong or already used' },
  totpSetupExpired: { zh: '设置已过期，请重新开始', en: 'Setup expired. Please start again.' },
  totpAlreadyEnabled: { zh: '两步验证已经开启', en: 'Two-step verification is already on' },
  totpNotEnabled: { zh: '两步验证没有开启', en: 'Two-step verification is not on' },
  totpRequired: { zh: '请输入两步验证码', en: 'Enter your two-step verification code' },
  totpTooMany: {
    zh: '验证码错误次数过多，请 24 小时后再试，或重置密码',
    en: 'Too many wrong codes. Try again in 24 hours, or reset your password.',
  },
  nameInvalid: {
    zh: '名字需要 1 到 20 个字符，不能包含换行',
    en: "Names must be 1 to 20 characters and can't contain line breaks",
  },
}

type Lang = 'zh' | 'en'
export type Purpose = 'register' | 'reset_password'
export type LegalKind = 'terms' | 'privacy'
export type Mail = { email: string; purpose: Purpose; code: string }
type User = {
  id: string
  email: string
  password: string
  nickname: string | null
  termsVersion: string | null
  /** 会话里的账号资料（约定 §3.2），时间是 ISO 8601 */
  createdAt: string
  passwordUpdatedAt: string | null
  termsAgreedAt: string | null
  nicknameRev: number
  language: Lang | null
  failures: number
  lockedUntil: number
  /** 开启后才有；恢复码存归一化后的写法，用掉就删 */
  recoveryCodes: Set<string> | null
  /** 取了密钥还没确认时的失效时间 */
  pendingUntil: number
  codeFailures: { count: number; endsAt: number }
}
type Session = { user: User; expiresAt: number; mfa: boolean }
type Code = {
  email: string
  purpose: Purpose
  code: string
  createdAt: number
  delivered: boolean
  attempts: number
  used: boolean
}

export class ApiError extends Error {
  readonly status: number
  readonly retryAfterSeconds: number | undefined
  readonly key: keyof typeof MESSAGES
  readonly mfaRequired: true | undefined
  readonly #n: number | undefined

  constructor(
    status: number,
    key: keyof typeof MESSAGES,
    o: { retryAfterSeconds?: number; n?: number; mfaRequired?: true } = {},
  ) {
    super(key)
    this.status = status
    this.retryAfterSeconds = o.retryAfterSeconds
    this.key = key
    this.mfaRequired = o.mfaRequired
    this.#n = o.n
  }

  text(lang: Lang) {
    return MESSAGES[this.key][lang].replace('{n}', String(this.#n))
  }
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new ApiError(400, 'badRequest')
  return value
}

const normalize = (email: string) => email.trim().toLowerCase()

function validEmail(value: unknown): string {
  const email = typeof value === 'string' ? normalize(value) : ''
  if (email.length > 254 || !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) {
    throw new ApiError(400, 'invalidEmail')
  }
  return email
}

function validPassword(value: unknown): string {
  const password = text(value)
  if (password.length < 8) throw new ApiError(400, 'passwordTooShort')
  if (password.length > 64) throw new ApiError(400, 'passwordTooLong')
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new ApiError(400, 'passwordNeedsBoth')
  }
  return password
}

function validNickname(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : ''
  if (name === '' || [...name].length > 20 || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(name)) {
    throw new ApiError(400, 'nameInvalid')
  }
  return name
}

const randomBase32 = (length: number) =>
  Array.from({ length }, () => BASE32[randomInt(BASE32.length)]).join('')

const normalizeRecovery = (code: string) => code.replace(/[\s-]/g, '').toLowerCase()

function newRecoveryCodes(): string[] {
  return Array.from({ length: RECOVERY_CODES }, () => {
    const chars = randomBase32(10).toLowerCase()
    return `${chars.slice(0, 5)}-${chars.slice(5)}`
  })
}

/** 登录和管理接口里的 code：和真实服务一样最长 32 个字符 */
function codeText(value: unknown): string {
  const code = text(value)
  if (code.length > 32) throw new ApiError(400, 'badRequest')
  return code
}

function defaultHtml(kind: LegalKind, lang: Lang) {
  const title = { terms: ['用户协议', 'Terms of Service'], privacy: ['隐私政策', 'Privacy Policy'] }
  return lang === 'zh'
    ? `<h1>${title[kind][0]}</h1><p>这是测试用的协议正文。</p>`
    : `<h1>${title[kind][1]}</h1><p>This is placeholder text for tests.</p>`
}

/** 一份全新的状态；reset 就是换一份新的。 */
/** 总后台的统计样例（约定 §2.1）；没配时按两个站都没接上回 */
export type Stats = { overview: (days: number) => object; users: object; user: object | null }

export function createState(now: () => number, onMail?: (mail: Mail) => void) {
  const users = new Map<string, User>()
  const sessions = new Map<string, Session>()
  const legalHtml = new Map<LegalKind, string>()
  const ipWindows = new Map<string, { count: number; endsAt: number }>()
  let codes: Code[] = []
  let sentAt: number[] = []
  let termsVersion = DEFAULT_TERMS_VERSION
  let nextId = 10001
  let ownerId: string | null = null
  let todo: object = {
    secretary: { status: 'not_ready' },
    blog: { status: 'not_ready' },
  }

  let stats: Stats = {
    overview: () => ({
      from: '2026-12-02',
      to: '2026-12-31',
      users: { total: 0, new: 0 },
      secretary: { status: 'not_ready' },
      blog: { status: 'not_ready' },
    }),
    users: {
      items: [],
      page: 1,
      pageSize: 50,
      total: 0,
      secretaryStatus: 'not_ready',
      blogStatus: 'not_ready',
    },
    user: null,
  }

  const timestamp = () => new Date(now()).toISOString()

  /** 总后台的进入条件：不是所有者一律 404，没过两步验证 403 */
  function asOwner(token: string | undefined, body: () => object) {
    const session = findSession(token)
    if (!session || session.user.id !== ownerId) {
      return { status: 404, body: { statusCode: 404, message: 'Not Found' } }
    }
    if (!session.mfa) {
      const refused = { statusCode: 403, message: '请求格式不正确', mfaRequired: true }
      return { status: 403, body: refused }
    }
    return { status: 200, body: body() }
  }

  function addUser(u: Pick<User, 'email' | 'password' | 'nickname' | 'termsVersion'>) {
    const user: User = {
      createdAt: timestamp(),
      passwordUpdatedAt: null,
      termsAgreedAt: u.termsVersion === null ? null : timestamp(),
      nicknameRev: 0,
      language: null,
      ...u,
      id: String(nextId++),
      failures: 0,
      lockedUntil: 0,
      recoveryCodes: null,
      pendingUntil: 0,
      codeFailures: { count: 0, endsAt: 0 },
    }
    users.set(user.email, user)
    return user
  }

  function openSession(user: User, mfa = false) {
    const token = randomBytes(32).toString('base64url')
    sessions.set(token, { user, expiresAt: now() + SESSION_TTL, mfa })
    return { token, status: statusOf(user) }
  }

  function closeSessions(user: User) {
    for (const [token, session] of sessions) if (session.user === user) sessions.delete(token)
  }

  function statusOf(user: User): 'active' | 'terms_required' {
    return user.termsVersion === termsVersion ? 'active' : 'terms_required'
  }

  function findSession(token: string | undefined) {
    const session = token === undefined ? undefined : sessions.get(token)
    return session && session.expiresAt > now() ? session : undefined
  }

  function requireSession(token: string | undefined) {
    const session = findSession(token)
    if (!session) throw new ApiError(401, 'sessionExpired')
    return session
  }

  function assertNotLocked(user: User) {
    const time = now()
    if (user.lockedUntil <= time) return
    const retryAfterSeconds = Math.ceil((user.lockedUntil - time) / SECOND)
    const n = Math.ceil(retryAfterSeconds / 60)
    throw new ApiError(429, 'locked', { n, retryAfterSeconds })
  }

  function recordFailure(user: User) {
    if (++user.failures < LOGIN_FAILURES) return
    user.failures = 0
    user.lockedUntil = now() + LOGIN_LOCK
  }

  /** 验证码（含恢复码）错误另计：24 小时固定窗口内最多 10 次。通过返回 true，恢复码随即作废 */
  function acceptSecondFactor(user: User, input: string, { totpOnly = false } = {}) {
    const time = now()
    const failed = user.codeFailures.endsAt > time ? user.codeFailures : null
    if (failed && failed.count >= TOTP_FAILURES) {
      const retryAfterSeconds = Math.ceil((failed.endsAt - time) / SECOND)
      throw new ApiError(429, 'totpTooMany', { retryAfterSeconds })
    }
    const code = input.replace(/\s/g, '')
    if (code === TOTP_CODE) return true
    if (!totpOnly && user.recoveryCodes?.delete(normalizeRecovery(code))) return true
    if (failed) failed.count++
    else user.codeFailures = { count: 1, endsAt: time + TOTP_WINDOW }
    return false
  }

  /** 管理接口里输错：计入连续失败次数，用 400（401 只表示会话失效） */
  function reject(user: User, key: 'passwordWrong' | 'totpRejected'): never {
    recordFailure(user)
    throw new ApiError(400, key)
  }

  /** disable 和换恢复码共用的检查，顺序与真实服务一样 */
  function checkManage(
    token: string | undefined,
    body: Record<string, unknown>,
    options?: { totpOnly: boolean },
  ) {
    const { user } = requireSession(token)
    const password = text(body.password)
    const code = codeText(body.code)
    assertNotLocked(user)
    if (user.password !== password) reject(user, 'passwordWrong')
    if (!user.recoveryCodes) throw new ApiError(409, 'totpNotEnabled')
    if (!acceptSecondFactor(user, code, options)) reject(user, 'totpRejected')
    return user
  }

  function issueRecoveryCodes(user: User) {
    const recoveryCodes = newRecoveryCodes()
    user.recoveryCodes = new Set(recoveryCodes.map(normalizeRecovery))
    return { recoveryCodes }
  }

  function consumeCode(email: string, purpose: Purpose, value: unknown) {
    const code = codes.findLast((c) => c.email === email && c.purpose === purpose)
    const usable =
      code && !code.used && code.createdAt + CODE_TTL > now() && code.attempts < CODE_ATTEMPTS
    if (!usable) throw new ApiError(400, 'codeInvalid')
    code.attempts++
    if (code.code !== value) throw new ApiError(400, 'codeInvalid')
    code.used = true
  }

  return {
    seedUser(u: {
      email: string
      password: string
      nickname?: string | null
      termsVersion?: string | null
      /** 已开启两步验证 */
      totp?: boolean
      createdAt?: string
      passwordUpdatedAt?: string
      language?: Lang
      /** 站点所有者：只有这个账号看得到总后台 */
      owner?: boolean
    }) {
      const { email, password, nickname = null, termsVersion: agreed = termsVersion } = u
      const user = addUser({ email: normalize(email), password, nickname, termsVersion: agreed })
      user.createdAt = u.createdAt ?? user.createdAt
      user.passwordUpdatedAt = u.passwordUpdatedAt ?? null
      user.language = u.language ?? null
      if (u.totp) issueRecoveryCodes(user)
      if (u.owner) ownerId = user.id
    },

    codeFor(email: string, purpose: Purpose): string {
      const code = codes.findLast(
        (c) => c.email === normalize(email) && c.purpose === purpose && c.delivered,
      )
      if (!code) throw new Error(`没有给 ${email} 发过 ${purpose} 验证码`)
      return code.code
    },

    setTermsVersion(version: string) {
      termsVersion = version
    },

    setLegalHtml(kind: LegalKind, html: string) {
      legalHtml.set(kind, html)
    },

    /** 四个接口共用的按 IP 额度 */
    countRequest(ip: string) {
      const time = now()
      let window = ipWindows.get(ip)
      if (!window || window.endsAt <= time) {
        window = { count: 0, endsAt: time + IP_WINDOW }
        ipWindows.set(ip, window)
      }
      if (window.count >= IP_LIMIT) {
        const retryAfterSeconds = Math.ceil((window.endsAt - time) / SECOND)
        throw new ApiError(429, 'ipLimited', { retryAfterSeconds })
      }
      window.count++
    },

    sendCode(body: Record<string, unknown>) {
      const email = validEmail(body.email)
      const { purpose } = body
      if (purpose !== 'register' && purpose !== 'reset_password') {
        throw new ApiError(400, 'badRequest')
      }
      const time = now()
      // 先看全站上限再看邮箱：达到上限后，结果不能因邮箱是否注册而不同
      sentAt = sentAt.filter((at) => at + DAY > time)
      if (sentAt.length >= MAILS_PER_DAY) throw new ApiError(503, 'mailFailed')
      const registered = users.has(email)
      if (purpose === 'register' && registered) throw new ApiError(409, 'emailTaken')

      const recent = codes.filter(
        (c) => c.email === email && c.purpose === purpose && c.createdAt + HOUR > time,
      )
      const last = recent.at(-1)
      if (last && last.createdAt + CODE_COOLDOWN > time) {
        const n = Math.ceil((last.createdAt + CODE_COOLDOWN - time) / SECOND)
        throw new ApiError(429, 'codeTooFrequent', { n, retryAfterSeconds: n })
      }
      if (recent.length >= CODES_PER_HOUR) {
        const retryAfterSeconds = Math.ceil((recent[0].createdAt + HOUR - time) / SECOND)
        throw new ApiError(429, 'codeTooMany', { retryAfterSeconds })
      }

      const code = String(randomInt(1_000_000)).padStart(6, '0')
      // 重置密码时未注册的邮箱照样占冷却和次数，只是不发信
      const delivered = purpose === 'register' || registered
      codes.push({ email, purpose, code, createdAt: time, delivered, attempts: 0, used: false })
      if (delivered) {
        sentAt.push(time)
        onMail?.({ email, purpose, code })
      }
      return { resendAfterSeconds: CODE_COOLDOWN / SECOND }
    },

    register(body: Record<string, unknown>) {
      const email = validEmail(body.email)
      const nickname = validNickname(body.nickname)
      const password = validPassword(body.password)
      // 在消耗验证码之前检查，重新同意后不用再收一次验证码
      if (body.termsVersion !== termsVersion) throw new ApiError(400, 'termsOutdated')
      consumeCode(email, 'register', body.code)
      if (users.has(email)) throw new ApiError(409, 'emailTaken')
      return openSession(addUser({ email, password, nickname, termsVersion }))
    },

    login(body: Record<string, unknown>) {
      // 和真实服务的请求体校验一样，排在一切核对之前
      const code = body.code == null ? '' : codeText(body.code).trim()
      const user = typeof body.email === 'string' ? users.get(normalize(body.email)) : undefined
      if (user) assertNotLocked(user)
      if (!user || user.password !== body.password) {
        if (user) recordFailure(user)
        throw new ApiError(401, 'loginFailed')
      }
      const enabled = user.recoveryCodes !== null
      if (enabled) {
        // 没给验证码不算一次失败，也不清零
        if (!code) throw new ApiError(401, 'totpRequired', { mfaRequired: true })
        if (!acceptSecondFactor(user, code)) {
          recordFailure(user)
          throw new ApiError(401, 'totpRejected', { mfaRequired: true })
        }
      }
      user.failures = 0
      return openSession(user, enabled)
    },

    resetPassword(body: Record<string, unknown>) {
      const email = validEmail(body.email)
      const password = validPassword(body.newPassword)
      consumeCode(email, 'reset_password', body.code)
      const user = users.get(email)
      if (!user) throw new ApiError(400, 'codeInvalid')
      Object.assign(user, { password, failures: 0, lockedUntil: 0 })
      user.passwordUpdatedAt = timestamp()
      user.codeFailures = { count: 0, endsAt: 0 }
      closeSessions(user)
    },

    session(token: string | undefined) {
      const session = findSession(token)
      if (!session) return { status: 'anonymous' as const }
      const { id, email, nickname, createdAt, passwordUpdatedAt } = session.user
      const { termsVersion: agreed, termsAgreedAt, nicknameRev, language } = session.user
      return {
        status: statusOf(session.user),
        user: {
          id,
          email,
          nickname,
          createdAt,
          passwordUpdatedAt,
          termsVersion: agreed,
          termsAgreedAt,
          nicknameRev,
          language,
        },
        totpEnabled: session.user.recoveryCodes !== null,
        mfa: session.mfa,
        ...(session.user.id === ownerId && { owner: true as const }),
      }
    },

    refresh(token: string | undefined) {
      const session = requireSession(token)
      if (statusOf(session.user) === 'terms_required') throw new ApiError(401, 'refreshNeedsTerms')
      session.expiresAt = now() + SESSION_TTL
    },

    logout(token: string | undefined) {
      if (token !== undefined) sessions.delete(token)
    },

    agreeTerms(token: string | undefined, version: unknown) {
      const { user } = requireSession(token)
      if (version !== termsVersion) throw new ApiError(400, 'termsOutdated')
      user.termsVersion = termsVersion
      user.termsAgreedAt = timestamp()
    },

    setNickname(token: string | undefined, body: Record<string, unknown>) {
      const { user } = requireSession(token)
      if (statusOf(user) === 'terms_required') throw new ApiError(403, 'termsOutdated')
      user.nickname = validNickname(body.nickname)
      return { nickname: user.nickname, nicknameRev: ++user.nicknameRev }
    },

    setLanguage(token: string | undefined, body: Record<string, unknown>) {
      const { user } = requireSession(token)
      if (statusOf(user) === 'terms_required') throw new ApiError(403, 'termsOutdated')
      const { language } = body
      if (language !== 'zh' && language !== 'en') throw new ApiError(400, 'badRequest')
      user.language = language
      return { language }
    },

    deleteAccount(token: string | undefined) {
      const { user } = requireSession(token)
      closeSessions(user)
      users.delete(user.email)
      codes = codes.filter((c) => c.email !== user.email)
    },

    totpStatus(token: string | undefined) {
      const { user } = requireSession(token)
      return {
        enabled: user.recoveryCodes !== null,
        recoveryCodesLeft: user.recoveryCodes?.size ?? 0,
      }
    },

    totpSetup(token: string | undefined, body: Record<string, unknown>) {
      const { user } = requireSession(token)
      const password = text(body.password)
      assertNotLocked(user)
      if (user.password !== password) reject(user, 'passwordWrong')
      if (user.recoveryCodes) throw new ApiError(409, 'totpAlreadyEnabled')
      user.pendingUntil = now() + TOTP_PENDING
      const secret = randomBase32(32)
      const label = `curryxu.com:${encodeURIComponent(user.email)}`
      const query = `secret=${secret}&issuer=curryxu.com&algorithm=SHA1&digits=6&period=30`
      return { secret, otpauthUri: `otpauth://totp/${label}?${query}` }
    },

    totpEnable(token: string | undefined, body: Record<string, unknown>) {
      const session = requireSession(token)
      const { user } = session
      const code = codeText(body.code)
      assertNotLocked(user)
      if (user.recoveryCodes) throw new ApiError(409, 'totpAlreadyEnabled')
      if (user.pendingUntil <= now()) throw new ApiError(400, 'totpSetupExpired')
      // 这时还没有恢复码，只认验证码
      if (!acceptSecondFactor(user, code)) reject(user, 'totpRejected')
      user.pendingUntil = 0
      session.mfa = true
      return issueRecoveryCodes(user)
    },

    totpDisable(token: string | undefined, body: Record<string, unknown>) {
      const user = checkManage(token, body)
      user.recoveryCodes = null
      // 真实服务删掉整行，错误次数跟着没了
      user.codeFailures = { count: 0, endsAt: 0 }
      // 重新开启后，这些会话也不恢复通过状态
      for (const session of sessions.values()) if (session.user === user) session.mfa = false
    },

    totpRegenerate(token: string | undefined, body: Record<string, unknown>) {
      return issueRecoveryCodes(checkManage(token, body, { totpOnly: true }))
    },

    /** 总后台的清单和统计（docs/contracts/owner-console.md） */
    adminTodo: (token: string | undefined) => asOwner(token, () => todo),
    adminOverview: (token: string | undefined, days: number) =>
      asOwner(token, () => stats.overview(days)),
    adminUsers: (token: string | undefined) => asOwner(token, () => stats.users),
    // 没配样例时和真服务一样：没有这个账号
    adminUser(token: string | undefined) {
      const reply = asOwner(token, () => stats.user ?? {})
      if (reply.status !== 200 || stats.user) return reply
      return { status: 404, body: { statusCode: 404, message: 'Not Found' } }
    },

    setStats(value: Stats) {
      stats = value
    },

    setTodo(value: object) {
      todo = value
    },

    /** 会话还在，但本次登录不再算通过两步验证 */
    forgetSecondFactor() {
      for (const session of sessions.values()) session.mfa = false
    },

    legalVersions: () => ({ termsVersion, privacyVersion: termsVersion }),

    legalDocument: (kind: LegalKind, lang: Lang) => ({
      version: termsVersion,
      html: legalHtml.get(kind) ?? defaultHtml(kind, lang),
      language: lang,
    }),
  }
}
