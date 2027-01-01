import { Controller, Get, Req, UseGuards } from '@nestjs/common'
import { OwnerGuard, type OwnerRequest } from './owner.guard'
import { TodoService } from './todo.service'

// 只认 cx_refresh，路径因此必须在 /api/auth 下；不开跨域
@Controller('api/auth/admin')
@UseGuards(OwnerGuard)
export class AdminController {
  constructor(private readonly todos: TodoService) {}

  @Get('todo')
  todo(@Req() req: OwnerRequest) {
    // 守卫放行时一定写了 ownerId
    return this.todos.todo(req.ownerId as string)
  }
}
