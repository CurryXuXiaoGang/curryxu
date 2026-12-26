import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common'
import { AuthService } from './auth.service'

@Controller('api/legal')
export class LegalAgreeController {
  constructor(private readonly auth: AuthService) {}

  // 只给 App 用：只认 Bearer，读 Cookie 的话网页端就得另外防跨站伪造
  @Post('agree')
  @HttpCode(200)
  async agree(
    @Headers('authorization') authorization: string | undefined,
    @Body('version') version: unknown,
  ) {
    const token = authorization?.match(/^Bearer (\S+)$/)?.[1]
    await this.auth.agreeTermsByAccessToken(token, version)
    return { success: true }
  }
}
