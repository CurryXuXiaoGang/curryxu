/** message 为 null 时，页面显示自己的「服务暂时不可用，请稍后重试」。 */
export type Failure = {
  ok: false
  status: number | null
  message: string | null
  retryAfterSeconds?: number
}
export type Result<T> = { ok: true; value: T } | Failure

export type User = { id: string; email: string; nickname: string | null }
export type Session = { status: 'anonymous' } | { status: 'active' | 'terms_required'; user: User }

export type AuthApi = {
  session(): Promise<Result<Session>>
  refresh(): Promise<Result<true>>
  logout(): Promise<Result<true>>
  deleteAccount(): Promise<Result<true>>
  login(i: {
    email: string
    password: string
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
  agreeTerms(version: string): Promise<Result<true>>
  legalVersion(): Promise<Result<{ termsVersion: string; privacyVersion: string }>>
  legalDocument(
    kind: 'terms' | 'privacy',
  ): Promise<Result<{ version: string; html: string; language: string }>>
}
