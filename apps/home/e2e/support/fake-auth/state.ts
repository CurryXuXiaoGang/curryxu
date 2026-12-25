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

// 文案与登录服务（沿用「我的秘书」）一样；来源不允许、版本过期、按地址限流三条是这里定的
const MESSAGES = {
  badRequest: { zh: '请求格式不正确', en: 'Invalid request' },
  forbiddenOrigin: { zh: '不允许的来源', en: 'Origin not allowed' },
  termsOutdated: {
    zh: '协议版本已更新，请重新阅读',
    en: 'The terms have been updated. Please read them again.',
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
  failures: number
  lockedUntil: number
}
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
  readonly #n: number | undefined

  constructor(
    status: number,
    key: keyof typeof MESSAGES,
    o: { retryAfterSeconds?: number; n?: number } = {},
  ) {
    super(key)
    this.status = status
    this.retryAfterSeconds = o.retryAfterSeconds
    this.key = key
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

function defaultHtml(kind: LegalKind, lang: Lang) {
  const title = { terms: ['用户协议', 'Terms of Service'], privacy: ['隐私政策', 'Privacy Policy'] }
  return lang === 'zh'
    ? `<h1>${title[kind][0]}</h1><p>这是测试用的协议正文。</p>`
    : `<h1>${title[kind][1]}</h1><p>This is placeholder text for tests.</p>`
}

/** 一份全新的状态；reset 就是换一份新的。 */
export function createState(now: () => number, onMail?: (mail: Mail) => void) {
  const users = new Map<string, User>()
  const sessions = new Map<string, { user: User; expiresAt: number }>()
  const legalHtml = new Map<LegalKind, string>()
  const ipWindows = new Map<string, { count: number; endsAt: number }>()
  let codes: Code[] = []
  let sentAt: number[] = []
  let termsVersion = DEFAULT_TERMS_VERSION
  let nextId = 10001

  function addUser(u: Pick<User, 'email' | 'password' | 'nickname' | 'termsVersion'>) {
    const user: User = { ...u, id: String(nextId++), failures: 0, lockedUntil: 0 }
    users.set(user.email, user)
    return user
  }

  function openSession(user: User) {
    const token = randomBytes(32).toString('base64url')
    sessions.set(token, { user, expiresAt: now() + SESSION_TTL })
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
    }) {
      const { email, password, nickname = null, termsVersion: agreed = termsVersion } = u
      addUser({ email: normalize(email), password, nickname, termsVersion: agreed })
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
      const user = typeof body.email === 'string' ? users.get(normalize(body.email)) : undefined
      const time = now()
      if (user && user.lockedUntil > time) {
        const retryAfterSeconds = Math.ceil((user.lockedUntil - time) / SECOND)
        throw new ApiError(429, 'locked', {
          n: Math.ceil(retryAfterSeconds / 60),
          retryAfterSeconds,
        })
      }
      if (!user || user.password !== body.password) {
        if (user && ++user.failures >= LOGIN_FAILURES) {
          user.failures = 0
          user.lockedUntil = time + LOGIN_LOCK
        }
        throw new ApiError(401, 'loginFailed')
      }
      user.failures = 0
      return openSession(user)
    },

    resetPassword(body: Record<string, unknown>) {
      const email = validEmail(body.email)
      const password = validPassword(body.newPassword)
      consumeCode(email, 'reset_password', body.code)
      const user = users.get(email)
      if (!user) throw new ApiError(400, 'codeInvalid')
      Object.assign(user, { password, failures: 0, lockedUntil: 0 })
      closeSessions(user)
    },

    session(token: string | undefined) {
      const session = findSession(token)
      if (!session) return { status: 'anonymous' as const }
      const { id, email, nickname } = session.user
      return { status: statusOf(session.user), user: { id, email, nickname } }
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
    },

    deleteAccount(token: string | undefined) {
      const { user } = requireSession(token)
      closeSessions(user)
      users.delete(user.email)
      codes = codes.filter((c) => c.email !== user.email)
    },

    legalVersions: () => ({ termsVersion, privacyVersion: termsVersion }),

    legalDocument: (kind: LegalKind, lang: Lang) => ({
      version: termsVersion,
      html: legalHtml.get(kind) ?? defaultHtml(kind, lang),
      language: lang,
    }),
  }
}
