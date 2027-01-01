import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { AUTH_CONFIG } from '../config'
import { AccessTokenService } from './access-token.service'
import { EventTokenService } from './event-token.service'
import { JwksController } from './jwks.controller'
import { KEY_SET, loadKeys } from './keys'
import { OwnerTokenService } from './owner-token.service'

@Module({
  imports: [JwtModule.register({})],
  controllers: [JwksController],
  providers: [
    { provide: KEY_SET, useFactory: loadKeys, inject: [AUTH_CONFIG] },
    AccessTokenService,
    EventTokenService,
    OwnerTokenService,
  ],
  exports: [AccessTokenService, EventTokenService, OwnerTokenService],
})
export class TokensModule {}
