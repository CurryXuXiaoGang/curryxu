import { Controller, Get, HttpStatus, Res } from '@nestjs/common'
import type { Response } from 'express'
import { HealthService } from './health.service'

@Controller()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('healthz')
  live(): { status: string } {
    return { status: 'ok' }
  }

  // 直接设状态码而不抛异常：这是给探针的应答，不走面向访客的错误格式
  @Get('readyz')
  async ready(@Res({ passthrough: true }) res: Response): Promise<{ status: string }> {
    if (await this.health.isDatabaseReachable()) return { status: 'ok' }
    res.status(HttpStatus.SERVICE_UNAVAILABLE)
    return { status: 'unavailable' }
  }
}
