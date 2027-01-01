import type { Lang } from '../i18n/detect'

/** message 为 null 时，页面显示自己的「服务暂时不可用，请稍后重试」。 */
export type Failure = {
  ok: false
  status: number | null
  message: string | null
  retryAfterSeconds?: number
  /** 登录缺验证码或验证码错：要显示验证码框（约定 §3.1），不比对提示文字 */
  mfaRequired?: true
}
export type Result<T> = { ok: true; value: T } | Failure

/** 后面几项旧版登录服务不返回：缺失就是 undefined，页面据此不显示，不能补 null 或 0 */
export type User = {
  id: string
  email: string
  nickname: string | null
  createdAt?: string
  passwordUpdatedAt?: string | null
  termsVersion?: string | null
  termsAgreedAt?: string | null
  nicknameRev?: number
  language?: Lang
}
export type Session =
  | { status: 'anonymous' }
  | {
      status: 'active' | 'terms_required'
      user: User
      /** 账号是否开启两步验证；登录服务还不支持时没有这个字段 */
      totpEnabled?: boolean
      /** 本会话是否通过两步验证 */
      mfa: boolean
      /** 账号是否是站点所有者：只有所有者的回复里有 */
      owner?: true
    }
export type TotpStatus = { enabled: boolean; recoveryCodesLeft: number }
export type TotpSetup = { secret: string; otpauthUri: string }
export type RecoveryCodes = { recoveryCodes: string[] }

export type AuthApi = {
  session(): Promise<Result<Session>>
  refresh(): Promise<Result<true>>
  logout(): Promise<Result<true>>
  setNickname(nickname: string): Promise<Result<{ nickname: string; nicknameRev: number }>>
  deleteAccount(): Promise<Result<true>>
  setLanguage(language: Lang): Promise<Result<true>>
  login(i: {
    email: string
    password: string
    /** 两步验证码或恢复码 */
    code?: string
  }): Promise<Result<{ status: 'active' | 'terms_required' }>>
  register(i: {
    email: string
    code: string
    password: string
    nickname: string
    termsVersion: string
  }): Promise<Result<true>>
  sendCode(i: {
    email: string
    purpose: 'register' | 'reset_password'
  }): Promise<Result<{ resendAfterSeconds: number }>>
  resetPassword(i: { email: string; code: string; newPassword: string }): Promise<Result<true>>
  totpStatus(): Promise<Result<TotpStatus>>
  totpSetup(password: string): Promise<Result<TotpSetup>>
  totpEnable(code: string): Promise<Result<RecoveryCodes>>
  totpDisable(password: string, code: string): Promise<Result<true>>
  totpRegenerate(password: string, code: string): Promise<Result<RecoveryCodes>>
  agreeTerms(version: string): Promise<Result<true>>
  legalVersion(): Promise<Result<{ termsVersion: string; privacyVersion: string }>>
  legalDocument(
    kind: 'terms' | 'privacy',
  ): Promise<Result<{ version: string; html: string; language: string }>>
}
