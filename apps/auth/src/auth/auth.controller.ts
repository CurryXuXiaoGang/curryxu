import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common'
import type { Request, Response } from 'express'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import { apiError } from '../http/api-exception.filter'
import { AuthThrottlerGuard } from '../http/auth-throttle'
import { isApp } from '../sessions/client'
import {
  clearAccessCookie,
  clearSessionCookies,
  readCookie,
  setAccessCookie,
  setRefreshCookie,
} from '../sessions/cookies'
import type { SessionTokens } from '../sessions/session.service'
import { AuthService } from './auth.service'
import { LoginDto, RegisterDto, ResetPasswordDto, SendCodeDto } from './dto'

@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  @Post('email/send-code')
  @UseGuards(AuthThrottlerGuard)
  @HttpCode(200)
  sendCode(@Body() dto: SendCodeDto) {
    return this.auth.sendCode(dto.email, dto.purpose)
  }

  @Post('register')
  @UseGuards(AuthThrottlerGuard)
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.respondWithSession(req, res, await this.auth.register(dto), 'active')
  }

  @Post('login')
  @UseGuards(AuthThrottlerGuard)
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { tokens, termsCurrent } = await this.auth.login(dto, isApp(req))
    return this.respondWithSession(req, res, tokens, termsCurrent ? 'active' : 'terms_required')
  }

  // 续期、退出和注销的请求体不走 DTO：类型不对的令牌和没带一样处理，退出对无效令牌也要返回成功
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Body('refreshToken') bodyToken: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const app = isApp(req)
    const token = this.refreshTokenOf(req, bodyToken)
    const result = await this.auth.refresh(token, !app)
    if (result.status !== 'active') {
      if (!app) {
        if (result.status === 'invalid') clearSessionCookies(res, this.config)
        else clearAccessCookie(res, this.config)
      }
      throw apiError(401, 'auth.refreshExpired')
    }
    if (app) return { accessToken: result.accessToken, refreshToken: token }
    setAccessCookie(res, result.accessToken, this.config)
    return { success: true }
  }

  @Post('logout')
  @HttpCode(200)
  async logout(
    @Body('refreshToken') bodyToken: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout(this.refreshTokenOf(req, bodyToken))
    if (!isApp(req)) clearSessionCookies(res, this.config)
    return { success: true }
  }

  @Post('account/delete')
  @HttpCode(200)
  async deleteAccount(
    @Body('refreshToken') bodyToken: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const deleted = await this.auth.deleteAccount(this.refreshTokenOf(req, bodyToken))
    if (!isApp(req)) clearSessionCookies(res, this.config)
    if (!deleted) throw apiError(401, 'auth.refreshExpired')
    return { success: true }
  }

  // 只给网页用：按两种客户端的约定，App 请求不读 Cookie
  @Get('session')
  async session(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = isApp(req) ? undefined : readCookie(req, 'cx_refresh')
    const result = await this.auth.sessionStatus(token)
    if (result.status === 'anonymous') {
      if (token) clearSessionCookies(res, this.config)
      return result
    }
    // 只给账号页决定要不要显示后台入口，后台接口另由 OwnerGuard 把关
    if (result.user.id !== this.config.ownerAccountId) return result
    return { ...result, owner: true }
  }

  // 博客每开一页问一次：不接 res，保证这里写不了也清不掉 Cookie
  @Get('signed-in')
  signedIn(@Req() req: Request) {
    return this.auth.signedIn(isApp(req) ? undefined : readCookie(req, 'cx_refresh'))
  }

  // 只给网页用。不续期、不发令牌：同意之后由页面自己调续期
  @Post('terms/agree')
  @HttpCode(200)
  async agreeTerms(
    @Body('version') version: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const app = isApp(req)
    const token = app ? undefined : readCookie(req, 'cx_refresh')
    if (!(await this.auth.agreeTermsBySession(token, version))) {
      if (!app) clearSessionCookies(res, this.config)
      throw apiError(401, 'auth.refreshExpired')
    }
    return { success: true }
  }

  // 只给网页用
  @Post('nickname')
  @HttpCode(200)
  async changeNickname(
    @Body('nickname') nickname: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const app = isApp(req)
    const token = app ? undefined : readCookie(req, 'cx_refresh')
    const updated = await this.auth.changeNicknameBySession(token, nickname)
    if (!updated) {
      if (!app) clearSessionCookies(res, this.config)
      throw apiError(401, 'auth.refreshExpired')
    }
    return updated
  }

  // 只给网页用
  @Post('language')
  @HttpCode(200)
  async changeLanguage(
    @Body('language') language: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const app = isApp(req)
    const token = app ? undefined : readCookie(req, 'cx_refresh')
    const updated = await this.auth.changeLanguageBySession(token, language)
    if (!updated) {
      if (!app) clearSessionCookies(res, this.config)
      throw apiError(401, 'auth.refreshExpired')
    }
    return updated
  }

  @Post('password/reset')
  @UseGuards(AuthThrottlerGuard)
  @HttpCode(200)
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.auth.resetPassword(dto)
    return { success: true }
  }

  private refreshTokenOf(req: Request, bodyToken: unknown): string | undefined {
    if (!isApp(req)) return readCookie(req, 'cx_refresh')
    return typeof bodyToken === 'string' && bodyToken ? bodyToken : undefined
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
