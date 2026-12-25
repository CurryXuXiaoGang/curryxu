import { Module } from '@nestjs/common'
import { TokensModule } from '../tokens/tokens.module'
import { SessionRepository } from './session.repository'
import { SessionService } from './session.service'

@Module({
  imports: [TokensModule],
  providers: [SessionService, SessionRepository],
  exports: [SessionService],
})
export class SessionsModule {}
