import 'reflect-metadata'
import { ConsoleLogger } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { AppModule } from './app.module'
import { systemClock, type Clock } from './clock'
import type { AuthConfig } from './config'

// main.ts 和集成测试共用，保证测试跑的就是线上的 HTTP 配置
export async function createApp(
  config: AuthConfig,
  overrides: { clock?: Clock } = {},
): Promise<NestExpressApplication> {
  return NestFactory.create<NestExpressApplication>(
    AppModule.forRoot(config, overrides.clock ?? systemClock),
    { logger: new ConsoleLogger({ json: true }), abortOnError: false },
  )
}
