import { Module } from '@nestjs/common'
import { EmailQuotaRepository } from './email-quota.repository'
import { VerificationCodeRepository } from './verification-code.repository'
import { VerificationCodeService } from './verification-code.service'

@Module({
  providers: [VerificationCodeService, VerificationCodeRepository, EmailQuotaRepository],
  exports: [VerificationCodeService, EmailQuotaRepository],
})
export class CodesModule {}
