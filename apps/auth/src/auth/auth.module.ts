import { Module } from '@nestjs/common'
import { ThrottlerModule } from '@nestjs/throttler'
import { CodesModule } from '../codes/codes.module'
import { AUTH_CONFIG } from '../config'
import { authThrottleOptions } from '../http/auth-throttle'
import { SessionsModule } from '../sessions/sessions.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { UserRepository } from './user.repository'

@Module({
  imports: [
    CodesModule,
    SessionsModule,
    ThrottlerModule.forRootAsync({ inject: [AUTH_CONFIG], useFactory: authThrottleOptions }),
  ],
  controllers: [AuthController],
  providers: [AuthService, UserRepository],
})
export class AuthModule {}
