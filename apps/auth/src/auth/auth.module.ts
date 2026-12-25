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
import { LegalAgreeController } from './legal-agree.controller'
import { UserRepository } from './user.repository'

@Module({
  imports: [
    CodesModule,
    SessionsModule,
    TokensModule,
    ThrottlerModule.forRootAsync({ inject: [AUTH_CONFIG], useFactory: authThrottleOptions }),
  ],
  controllers: [AuthController, LegalAgreeController],
  providers: [AuthService, UserRepository, AccountDeletionRepository],
})
export class AuthModule {}
