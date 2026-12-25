import { Module } from '@nestjs/common'
import { SessionsModule } from '../sessions/sessions.module'
import { EmailQuotaRepository } from './email-quota.repository'
import { VerificationCodeRepository } from './verification-code.repository'
import { VerificationCodeService } from './verification-code.service'

@Module({
  imports: [SessionsModule],
  providers: [VerificationCodeService, VerificationCodeRepository, EmailQuotaRepository],
  exports: [VerificationCodeService, EmailQuotaRepository],
})
export class CodesModule {}
