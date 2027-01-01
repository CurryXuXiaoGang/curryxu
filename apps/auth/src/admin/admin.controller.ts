import { Controller, Get, UseGuards } from '@nestjs/common'
import { OwnerGuard } from './owner.guard'

// 只认 cx_refresh，路径因此必须在 /api/auth 下；不开跨域
@Controller('api/auth/admin')
@UseGuards(OwnerGuard)
export class AdminController {
  @Get('todo')
  todo() {
    return { secretary: { status: 'not_ready' }, blog: { status: 'not_ready' } }
  }
}
