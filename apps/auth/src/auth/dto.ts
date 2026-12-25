import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator'
import type { VerificationPurpose } from '../entities/verification-code.entity'

export class SendCodeDto {
  @IsString()
  @MaxLength(320)
  email!: string

  @IsIn(['register', 'reset_password'])
  purpose!: VerificationPurpose
}

export class LoginDto {
  @IsString()
  @MaxLength(320)
  email!: string

  @IsString()
  @MaxLength(256)
  password!: string
}

// 只管类型和长度上限；格式与规则由 service 按固定顺序校验，好给出各自的提示
export class RegisterDto {
  @IsString()
  @MaxLength(320)
  email!: string

  @IsString()
  @MaxLength(16)
  code!: string

  @IsString()
  @MaxLength(256)
  password!: string

  @IsOptional()
  @IsString()
  nickname?: string

  @IsOptional()
  @IsString()
  termsVersion?: string
}

export class ResetPasswordDto {
  @IsString()
  @MaxLength(320)
  email!: string

  @IsString()
  @MaxLength(16)
  code!: string

  @IsString()
  @MaxLength(256)
  newPassword!: string
}
