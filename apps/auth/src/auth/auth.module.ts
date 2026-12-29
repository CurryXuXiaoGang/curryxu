import { Module } from '@nestjs/common'
import { ThrottlerModule } from '@nestjs/throttler'
import { CodesModule } from '../codes/codes.module'
import { AUTH_CONFIG } from '../config'
import { authThrottleOptions } from '../http/auth-throttle'
import { SessionsModule } from '../sessions/sessions.module'
import { TokensModule } from '../tokens/tokens.module'
import { AccountDeletionRepository } from './account-deletion.repository'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { LanguageSyncController } from './language-sync.controller'
import { LegalAgreeController } from './legal-agree.controller'
import { NicknameSyncController } from './nickname-sync.controller'
import { UserRepository } from './user.repository'
import { TotpController } from '../totp/totp.controller'
import { TotpRepository } from '../totp/totp.repository'
import { TotpService } from '../totp/totp.service'

@Module({
  imports: [
    CodesModule,
    SessionsModule,
    TokensModule,
    ThrottlerModule.forRootAsync({ inject: [AUTH_CONFIG], useFactory: authThrottleOptions }),
  ],
  controllers: [
    AuthController,
    LanguageSyncController,
    LegalAgreeController,
    NicknameSyncController,
    TotpController,
  ],
  providers: [AuthService, UserRepository, AccountDeletionRepository, TotpService, TotpRepository],
})
export class AuthModule {}
