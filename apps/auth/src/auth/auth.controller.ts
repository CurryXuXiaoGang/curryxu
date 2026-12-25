import { Body, Controller, HttpCode, Inject, Post, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import { isApp } from '../sessions/client'
import { clearAccessCookie, setAccessCookie, setRefreshCookie } from '../sessions/cookies'
import type { SessionTokens } from '../sessions/session.service'
import { AuthService } from './auth.service'
import { LoginDto, RegisterDto, SendCodeDto } from './dto'

@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  @Post('email/send-code')
  @HttpCode(200)
  sendCode(@Body() dto: SendCodeDto) {
    return this.auth.sendCode(dto.email, dto.purpose)
  }

  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.respondWithSession(req, res, await this.auth.register(dto), 'active')
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { tokens, termsCurrent } = await this.auth.login(dto)
    return this.respondWithSession(req, res, tokens, termsCurrent ? 'active' : 'terms_required')
  }

  // App 只从响应体拿令牌，网页只从 Cookie 拿
  private respondWithSession(
    req: Request,
    res: Response,
    tokens: SessionTokens,
    webStatus: 'active' | 'terms_required',
  ) {
    if (isApp(req)) {
      return { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken }
    }
    setRefreshCookie(res, tokens.refreshToken, this.config)
    if (webStatus === 'active') setAccessCookie(res, tokens.accessToken, this.config)
    else clearAccessCookie(res, this.config)
    return { status: webStatus }
  }
}
