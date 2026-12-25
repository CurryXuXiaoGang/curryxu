import { IsIn, IsString, MaxLength } from 'class-validator'
import type { VerificationPurpose } from '../entities/verification-code.entity'

export class SendCodeDto {
  @IsString()
  @MaxLength(320)
  email!: string

  @IsIn(['register', 'reset_password'])
  purpose!: VerificationPurpose
}
