import 'reflect-metadata'
import { ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { SiteClient } from './admin/site-client'
import type { AccountEventSender } from './account-events/account-event-sender'
import { AppModule } from './app.module'
import { systemClock, type Clock } from './clock'
import type { AuthConfig } from './config'
import type { EmailSender } from './email/email-sender'
import { ApiExceptionFilter } from './http/api-exception.filter'
import { corsMiddleware } from './http/cors.middleware'
import { noStoreMiddleware } from './http/no-store.middleware'
import { originSecretMiddleware } from './http/origin-secret.middleware'
import { originMiddleware } from './http/origin.middleware'
import { languageMiddleware } from './i18n/language-context'
import { logger } from './logging'

// main.ts 和集成测试共用，保证测试跑的就是线上的 HTTP 配置
export async function createApp(
  config: AuthConfig,
  overrides: {
    clock?: Clock
    emailSender?: EmailSender
    eventSender?: AccountEventSender
    siteClient?: SiteClient
    extraModules?: Parameters<typeof AppModule.forRoot>[2]
  } = {},
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forRoot(
      config,
      overrides.clock ?? systemClock,
      overrides.extraModules,
      overrides.emailSender,
      overrides.eventSender,
      overrides.siteClient,
    ),
    { logger, abortOnError: false },
  )
  // 在 init 之前挂上，才能排在请求体解析前面，让解析失败的应答也带语言和缓存头。
  // 顺序有讲究：拒绝应答要带语言和缓存头，预检要先过回源密钥，来源不对的请求到不了限流计数
  app.use(
    languageMiddleware,
    noStoreMiddleware,
    originSecretMiddleware(config.originSecrets),
    corsMiddleware(config),
    originMiddleware(config),
  )
  app.useGlobalFilters(new ApiExceptionFilter())
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }))
  // 须大于共用 ALB 的空闲超时（120 秒）：Node 默认 5 秒就关空闲连接，ALB 复用到它时回 502。
  // headersTimeout 要再大一点，否则复用的连接仍可能被它先掐掉
  const server = app.getHttpServer()
  server.keepAliveTimeout = 125_000
  server.headersTimeout = 126_000
  return app
}
