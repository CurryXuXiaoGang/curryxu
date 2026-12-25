import { Module } from '@nestjs/common'
import { CodesModule } from '../codes/codes.module'
import { SessionsModule } from '../sessions/sessions.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { UserRepository } from './user.repository'

@Module({
  imports: [CodesModule, SessionsModule],
  controllers: [AuthController],
  providers: [AuthService, UserRepository],
})
export class AuthModule {}
