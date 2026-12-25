import { Inject, Injectable } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { CLOCK, type Clock } from '../clock'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import { KEY_SET, type KeySet } from './keys'

const AUDIENCE = 'curryxu'
const LIFETIME_SECONDS = 900

@Injectable()
export class AccessTokenService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(KEY_SET) private readonly keys: KeySet,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  sign(user: { id: string; nickname: string | null }): Promise<string> {
    const iat = Math.floor(this.clock.now().getTime() / 1000)
    return this.jwt.signAsync(
      { iat, ...(user.nickname ? { nickname: user.nickname } : {}) },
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
}
