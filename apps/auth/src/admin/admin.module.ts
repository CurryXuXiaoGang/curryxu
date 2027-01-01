import { Module } from '@nestjs/common'
import { SessionsModule } from '../sessions/sessions.module'
import { AdminController } from './admin.controller'
import { OwnerGuard } from './owner.guard'

@Module({
  imports: [SessionsModule],
  controllers: [AdminController],
  providers: [OwnerGuard],
})
export class AdminModule {}
