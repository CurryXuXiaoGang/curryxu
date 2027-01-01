import { Body, Controller, Get, HttpCode, Post, Query, Req, UseGuards } from '@nestjs/common'
import { apiError } from '../http/api-exception.filter'
import { InsightsService } from './insights.service'
import { OwnerGuard, type OwnerRequest } from './owner.guard'
import { parseAccountId, parseDays, parsePage } from './params'
import { TodoService } from './todo.service'

// 参数在这里查而不用 DTO：要排在守卫后面，别人带坏参数也只能看到 404
function valid<T>(value: T | null): T {
  if (value === null) throw apiError(400, 'request.invalid')
  return value
}

// 守卫放行时一定写了 ownerId
const ownerOf = (req: OwnerRequest) => req.ownerId as string

// 只认 cx_refresh，路径因此必须在 /api/auth 下；不开跨域
@Controller('api/auth/admin')
@UseGuards(OwnerGuard)
export class AdminController {
  constructor(
    private readonly todos: TodoService,
    private readonly insights: InsightsService,
  ) {}

  @Get('todo')
  todo(@Req() req: OwnerRequest) {
    return this.todos.todo(ownerOf(req))
  }

  @Get('overview')
  overview(@Req() req: OwnerRequest, @Query('days') days: unknown) {
    return this.insights.overview(ownerOf(req), valid(parseDays(days)))
  }

  @Get('users')
  users(@Req() req: OwnerRequest, @Query('page') page: unknown) {
    return this.insights.users(ownerOf(req), valid(parsePage(page)))
  }

  // 用 POST 是为了账号编号不进网址
  @Post('user')
  @HttpCode(200)
  user(@Req() req: OwnerRequest, @Body() body: unknown) {
    const { id } = (body ?? {}) as { id?: unknown }
    return this.insights.user(ownerOf(req), valid(parseAccountId(id)))
  }
}
