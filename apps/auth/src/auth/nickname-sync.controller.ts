import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common'
import { AuthService } from './auth.service'

@Controller('api/auth/nickname')
export class NicknameSyncController {
  constructor(private readonly auth: AuthService) {}

  // 给秘书服务器和 App 用：只认 Bearer。来源校验对这条路径放行，所以这里绝不能读 Cookie
  @Post('sync')
  @HttpCode(200)
  sync(
    @Headers('authorization') authorization: string | undefined,
    @Body('nickname') nickname: unknown,
    @Body('ifRev') ifRev: unknown,
  ) {
    const token = authorization?.match(/^Bearer (\S+)$/)?.[1]
    return this.auth.changeNicknameByAccessToken(token, nickname, ifRev)
  }
}
