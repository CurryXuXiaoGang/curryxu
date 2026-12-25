import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import { AuthService } from './auth.service'
import { SendCodeDto } from './dto'

@Controller('api/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('email/send-code')
  @HttpCode(200)
  sendCode(@Body() dto: SendCodeDto) {
    return this.auth.sendCode(dto.email, dto.purpose)
  }
}
