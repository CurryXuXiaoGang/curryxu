// 按登录接口约定检查响应的形状：不符合返回 null，不抛异常；只取用到的字段
import type { RecoveryCodes, Session, TotpSetup, TotpStatus } from './types'

function fields(body: unknown): Record<string, unknown> {
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {}
}

export function parseSuccess(body: unknown): true | null {
  return fields(body).success === true ? true : null
}

export function parseRegistered(body: unknown): true | null {
  return fields(body).status === 'active' ? true : null
}

export function parseLogin(body: unknown): { status: 'active' | 'terms_required' } | null {
  const { status } = fields(body)
  return status === 'active' || status === 'terms_required' ? { status } : null
}

export function parseSession(body: unknown): Session | null {
  const { status, user, totpEnabled, mfa } = fields(body)
  if (status === 'anonymous') return { status }
  if (status !== 'active' && status !== 'terms_required') return null
  const { id, email, nickname = null } = fields(user)
  if (typeof id !== 'string' || typeof email !== 'string') return null
  if (nickname !== null && typeof nickname !== 'string') return null
  return {
    status,
    user: { id, email, nickname },
    totpEnabled: totpEnabled === true,
    mfa: mfa === true,
  }
}

export function parseTotpStatus(body: unknown): TotpStatus | null {
  const { enabled, recoveryCodesLeft } = fields(body)
  if (typeof enabled !== 'boolean' || typeof recoveryCodesLeft !== 'number') return null
  return { enabled, recoveryCodesLeft }
}

export function parseTotpSetup(body: unknown): TotpSetup | null {
  const { secret, otpauthUri } = fields(body)
  if (typeof secret !== 'string' || typeof otpauthUri !== 'string') return null
  return { secret, otpauthUri }
}

export function parseRecoveryCodes(body: unknown): RecoveryCodes | null {
  const { recoveryCodes } = fields(body)
  if (!Array.isArray(recoveryCodes) || !recoveryCodes.every((code) => typeof code === 'string')) {
    return null
  }
  return { recoveryCodes }
}

export function parseSendCode(body: unknown): { resendAfterSeconds: number } | null {
  const { resendAfterSeconds } = fields(body)
  return typeof resendAfterSeconds === 'number' ? { resendAfterSeconds } : null
}

export function parseLegalVersion(
  body: unknown,
): { termsVersion: string; privacyVersion: string } | null {
  const { termsVersion, privacyVersion } = fields(body)
  if (typeof termsVersion !== 'string' || typeof privacyVersion !== 'string') return null
  return { termsVersion, privacyVersion }
}

export function parseLegalDocument(
  body: unknown,
): { version: string; html: string; language: string } | null {
  const { version, html, language } = fields(body)
  if (typeof version !== 'string' || typeof html !== 'string' || typeof language !== 'string') {
    return null
  }
  return { version, html, language }
}

export function parseError(body: unknown): {
  message: string | null
  retryAfterSeconds?: number
  mfaRequired?: true
} {
  const { message, retryAfterSeconds, mfaRequired } = fields(body)
  return {
    message: typeof message === 'string' && message !== '' ? message : null,
    ...(typeof retryAfterSeconds === 'number' && { retryAfterSeconds }),
    ...(mfaRequired === true && { mfaRequired }),
  }
}
