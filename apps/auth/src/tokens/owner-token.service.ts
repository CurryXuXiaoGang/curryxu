import { Inject, Injectable } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { CLOCK, type Clock } from '../clock'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import { KEY_SET, type KeySet } from './keys'

// 只够发出这一次请求
const LIFETIME_SECONDS = 60

@Injectable()
export class OwnerTokenService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(KEY_SET) private readonly keys: KeySet,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  sign(ownerId: string, audience: string): Promise<string> {
    const iat = Math.floor(this.clock.now().getTime() / 1000)
    return this.jwt.signAsync(
      { iat, type: 'owner.query' },
      {
        algorithm: 'RS256',
        keyid: this.keys.signing.kid,
        privateKey: this.keys.signing.privateKey,
        issuer: this.config.siteOrigin,
        audience,
        subject: ownerId,
        expiresIn: LIFETIME_SECONDS,
      },
    )
  }
}
