import { IsString, MaxLength } from 'class-validator'

export class SetupTotpDto {
  @IsString()
  @MaxLength(256)
  password!: string
}

export class EnableTotpDto {
  @IsString()
  @MaxLength(32)
  code!: string
}

export class PasswordAndCodeDto {
  @IsString()
  @MaxLength(256)
  password!: string

  @IsString()
  @MaxLength(32)
  code!: string
}
