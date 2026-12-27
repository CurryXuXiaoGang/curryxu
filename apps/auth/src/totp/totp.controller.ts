import {
  Body,
  type CanActivate,
  Controller,
  createParamDecorator,
  type ExecutionContext,
  Get,
  HttpCode,
  Inject,
  Injectable,
  Post,
  UseGuards,
} from '@nestjs/common'
import type { Request, Response } from 'express'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import { apiError } from '../http/api-exception.filter'
import { AuthThrottlerGuard } from '../http/auth-throttle'
import { isApp } from '../sessions/client'
import { clearSessionCookies, readCookie } from '../sessions/cookies'
import { SessionService } from '../sessions/session.service'
import { EnableTotpDto, PasswordAndCodeDto, SetupTotpDto } from './dto'
import type { TotpSession } from './totp.repository'
import { TotpService } from './totp.service'

type TotpRequest = Request & { totpSession?: TotpSession }

// 用守卫是为了排在请求体校验之前：没登录的请求一律 401
@Injectable()
export class WebSessionGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<TotpRequest>()
    const token = isApp(req) ? undefined : readCookie(req, 'cx_refresh')
    const found = token ? await this.sessions.find(token) : null
    if (!found) {
      if (token) clearSessionCookies(context.switchToHttp().getResponse<Response>(), this.config)
      throw apiError(401, 'auth.refreshExpired')
    }
    req.totpSession = { userId: found.user.id, sessionId: found.session.id }
    return true
  }
}

const CurrentSession = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<TotpRequest>().totpSession,
)

// 只给网页用；和注销一样不看协议版本
@Controller('api/auth/totp')
export class TotpController {
  constructor(private readonly totp: TotpService) {}

  @Get()
  @UseGuards(WebSessionGuard)
  status(@CurrentSession() session: TotpSession) {
    return this.totp.status(session.userId)
  }

  @Post('setup')
  @UseGuards(AuthThrottlerGuard, WebSessionGuard)
  @HttpCode(200)
  setup(@CurrentSession() session: TotpSession, @Body() dto: SetupTotpDto) {
    return this.totp.setup(session, dto.password)
  }

  @Post('enable')
  @UseGuards(AuthThrottlerGuard, WebSessionGuard)
  @HttpCode(200)
  enable(@CurrentSession() session: TotpSession, @Body() dto: EnableTotpDto) {
    return this.totp.enable(session, dto.code)
  }

  @Post('disable')
  @UseGuards(AuthThrottlerGuard, WebSessionGuard)
  @HttpCode(200)
  async disable(@CurrentSession() session: TotpSession, @Body() dto: PasswordAndCodeDto) {
    await this.totp.disable(session, dto.password, dto.code)
    return { success: true }
  }

  @Post('recovery-codes')
  @UseGuards(AuthThrottlerGuard, WebSessionGuard)
  @HttpCode(200)
  recoveryCodes(@CurrentSession() session: TotpSession, @Body() dto: PasswordAndCodeDto) {
    return this.totp.regenerateRecoveryCodes(session, dto.password, dto.code)
  }
}
