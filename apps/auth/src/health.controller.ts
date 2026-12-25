import { Controller, Get, HttpStatus, Res } from '@nestjs/common'
import type { Response } from 'express'
import { DatabaseRepository } from './database.repository'

@Controller()
export class HealthController {
  constructor(private readonly database: DatabaseRepository) {}

  @Get('healthz')
  live(): { status: string } {
    return { status: 'ok' }
  }

  // 直接设状态码而不抛异常：这是给探针的应答，不走面向访客的错误格式
  @Get('readyz')
  async ready(@Res({ passthrough: true }) res: Response): Promise<{ status: string }> {
    try {
      await this.database.ping()
      return { status: 'ok' }
    } catch {
      res.status(HttpStatus.SERVICE_UNAVAILABLE)
      return { status: 'unavailable' }
    }
  }
}
