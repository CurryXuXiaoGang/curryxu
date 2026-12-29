import type { Lang } from '../i18n'
import {
  parseError,
  parseLegalDocument,
  parseLegalVersion,
  parseLogin,
  parseNickname,
  parseRecoveryCodes,
  parseRegistered,
  parseSendCode,
  parseSession,
  parseSuccess,
  parseTotpSetup,
  parseTotpStatus,
} from './guards'
import type { AuthApi, Failure, Result } from './types'

const TIMEOUT_MS = 15_000
const SEND_CODE = 'auth/email/send-code'

function failure(op: string, status: number, body: unknown): Failure {
  // 5xx 的提示是给开发者看的；只有发验证码的 503（发信失败、达到上限）是给用户看的
  const showMessage = (status >= 400 && status < 500) || (status === 503 && op === SEND_CODE)
  return { ok: false, status, message: null, ...(showMessage && parseError(body)) }
}

// 页面上有好几个实例，续期和退出常常不是同一个发的
let renewal: AbortController | undefined
let leaves = 0
let leaving = 0

/** 只给测试用 */
export function resetRenewal() {
  renewal = undefined
  leaves = leaving = 0
}

export function createAuthApi(o: {
  lang: Lang
  timeoutMs?: number
  fetchImpl?: typeof fetch
}): AuthApi {
  const { lang, timeoutMs = TIMEOUT_MS, fetchImpl = fetch } = o

  async function call<T>(
    method: 'GET' | 'POST',
    op: string,
    parse: (body: unknown) => T | null,
    input?: object,
    keepalive?: boolean,
    signal = AbortSignal.timeout(timeoutMs),
  ): Promise<Result<T>> {
    let status: number
    let text: string
    try {
      const response = await fetchImpl(`/api/${op}`, {
        method,
        credentials: 'same-origin',
        headers: {
          'Accept-Language': lang === 'zh' ? 'zh-CN' : 'en',
          ...(input && { 'Content-Type': 'application/json' }),
        },
        body: input && JSON.stringify(input),
        signal,
        keepalive,
      })
      status = response.status
      text = await response.text()
    } catch {
      // 超时、断网
      return { ok: false, status: null, message: null }
    }
    let body: unknown = null
    try {
      body = JSON.parse(text)
    } catch {
      // 网关可能返回 HTML：当作没有内容，下面按失败处理
    }
    if (status < 200 || status > 299) return failure(op, status, body)
    const value = parse(body)
    return value === null ? { ok: false, status, message: null } : { ok: true, value }
  }

  /** 保存成功后换一个带新语言、新昵称的访问令牌；不等它，失败了下次续期自然带上 */
  async function thenRenew<T>(save: () => Promise<Result<T>>): Promise<Result<T>> {
    // 退出、注销途中发的，或之后又开始过退出、注销的：续期晚到会把 Cookie 写回去
    const mark = leaving ? -1 : leaves
    const result = await save()
    if (result.ok && mark === leaves) {
      renewal?.abort()
      const own = (renewal = new AbortController())
      // 不用 AbortSignal.any：旧版 Safari 没有
      setTimeout(() => own.abort(), timeoutMs)
      void call('POST', 'auth/refresh', parseSuccess, undefined, false, own.signal)
    }
    return result
  }

  async function leave(op: string) {
    renewal?.abort()
    leaves++
    leaving++
    const result = await call('POST', op, parseSuccess)
    leaving--
    return result
  }

  return {
    session: () => call('GET', 'auth/session', parseSession),
    refresh: () => call('POST', 'auth/refresh', parseSuccess),
    logout: () => leave('auth/logout'),
    deleteAccount: () => leave('auth/account/delete'),
    setNickname: (nickname) =>
      thenRenew(() => call('POST', 'auth/nickname', parseNickname, { nickname })),
    // 点完马上换页面也要发得出去；返回内容没人用
    setLanguage: (language) =>
      thenRenew(() => call('POST', 'auth/language', () => true, { language }, true)),
    // code 为 undefined 时 JSON 里没有这个字段
    login: ({ email, password, code }) =>
      call('POST', 'auth/login', parseLogin, { email, password, code }),
    register: ({ email, code, password, nickname, termsVersion }) =>
      call('POST', 'auth/register', parseRegistered, {
        email,
        code,
        password,
        nickname,
        termsVersion,
      }),
    sendCode: ({ email, purpose }) => call('POST', SEND_CODE, parseSendCode, { email, purpose }),
    resetPassword: ({ email, code, newPassword }) =>
      call('POST', 'auth/password/reset', parseSuccess, { email, code, newPassword }),
    totpStatus: () => call('GET', 'auth/totp', parseTotpStatus),
    totpSetup: (password) => call('POST', 'auth/totp/setup', parseTotpSetup, { password }),
    totpEnable: (code) => call('POST', 'auth/totp/enable', parseRecoveryCodes, { code }),
    totpDisable: (password, code) =>
      call('POST', 'auth/totp/disable', parseSuccess, { password, code }),
    totpRegenerate: (password, code) =>
      call('POST', 'auth/totp/recovery-codes', parseRecoveryCodes, { password, code }),
    agreeTerms: (version) => call('POST', 'auth/terms/agree', parseSuccess, { version }),
    legalVersion: () => call('GET', 'legal/version', parseLegalVersion),
    legalDocument: (kind) => call('GET', `legal/${kind}`, parseLegalDocument),
  }
}
