import { Inject, Injectable } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { CLOCK, type Clock } from '../clock'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import { KEY_SET, type KeySet } from './keys'

// 受众与访问令牌不同，两种令牌才不能互相冒充
const AUDIENCE = 'mysecretary-events'
const LIFETIME_SECONDS = 300

@Injectable()
export class EventTokenService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(KEY_SET) private readonly keys: KeySet,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  // 每次发送都重签：jti 固定供接收方去重，iat 跟着当前时间走，重试时令牌不会过期
  sign(event: { id: string; userId: string }): Promise<string> {
    const iat = Math.floor(this.clock.now().getTime() / 1000)
    return this.jwt.signAsync(
      { iat, type: 'account.deleted' },
      {
        algorithm: 'RS256',
        keyid: this.keys.signing.kid,
        privateKey: this.keys.signing.privateKey,
        issuer: this.config.siteOrigin,
        audience: AUDIENCE,
        subject: event.userId,
        jwtid: event.id,
        expiresIn: LIFETIME_SECONDS,
      },
    )
  }
}
