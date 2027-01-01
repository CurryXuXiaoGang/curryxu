import { type DynamicModule, Module } from '@nestjs/common'
import { SessionsModule } from '../sessions/sessions.module'
import { TokensModule } from '../tokens/tokens.module'
import { AdminController } from './admin.controller'
import { AdminRepository } from './admin.repository'
import { HttpSiteClient } from './http-site-client'
import { InsightsService } from './insights.service'
import { OwnerGuard } from './owner.guard'
import { SiteBlockService } from './site-block.service'
import { SiteClient } from './site-client'
import { TodoService } from './todo.service'

@Module({})
export class AdminModule {
  // override 给测试换假实现
  static forRoot(override?: SiteClient): DynamicModule {
    return {
      module: AdminModule,
      imports: [SessionsModule, TokensModule],
      controllers: [AdminController],
      providers: [
        OwnerGuard,
        TodoService,
        InsightsService,
        AdminRepository,
        SiteBlockService,
        override
          ? { provide: SiteClient, useValue: override }
          : { provide: SiteClient, useFactory: () => new HttpSiteClient() },
      ],
    }
  }
}
