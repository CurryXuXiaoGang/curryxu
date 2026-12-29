import { createPublicKey } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { CLOCK, type Clock } from '../clock'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import type { Language } from '../i18n/language'
import { KEY_SET, type KeySet } from './keys'

const AUDIENCE = 'curryxu'
const LIFETIME_SECONDS = 900
const CLOCK_TOLERANCE_SECONDS = 30
// RFC 8176；恢复码同样记 otp
const MFA_AMR = ['pwd', 'otp', 'mfa']

@Injectable()
export class AccessTokenService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(KEY_SET) private readonly keys: KeySet,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  sign(
    user: {
      id: string
      nickname: string | null
      nicknameRev: number
      language: Language | null
      languageRev: number
    },
    mfa: boolean,
  ): Promise<string> {
    const iat = Math.floor(this.clock.now().getTime() / 1000)
    return this.jwt.signAsync(
      {
        iat,
        ...(user.nickname ? { nickname: user.nickname } : {}),
        nickname_rev: user.nicknameRev,
        ...(user.language ? { language: user.language } : {}),
        language_rev: user.languageRev,
        ...(mfa ? { amr: MFA_AMR } : {}),
      },
      {
        algorithm: 'RS256',
        keyid: this.keys.signing.kid,
        privateKey: this.keys.signing.privateKey,
        issuer: this.config.siteOrigin,
        audience: AUDIENCE,
        subject: user.id,
        expiresIn: LIFETIME_SECONDS,
      },
    )
  }

  // 任何解析或校验错误都只返回 null：原因对调用方没有区别，错误对象里还可能带令牌内容
  async verify(token: string): Promise<{ userId: string } | null> {
    try {
      const kid = this.jwt.decode<{ header: { kid?: string } } | null>(token, { complete: true })
        ?.header.kid
      const jwk = this.keys.publicJwks.find((key) => key.kid === kid)
      if (!jwk) return null
      const { sub, exp } = await this.jwt.verifyAsync<{ sub?: unknown; exp?: unknown }>(token, {
        publicKey: createPublicKey({ key: { ...jwk }, format: 'jwk' }),
        algorithms: ['RS256'],
        issuer: this.config.siteOrigin,
        audience: AUDIENCE,
        clockTolerance: CLOCK_TOLERANCE_SECONDS,
        clockTimestamp: Math.floor(this.clock.now().getTime() / 1000),
      })
      // 库会放过不带 exp 的令牌，那等于永不过期
      if (typeof sub !== 'string' || typeof exp !== 'number') return null
      return { userId: sub }
    } catch {
      return null
    }
  }
}
