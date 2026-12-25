import { type DynamicModule, Module } from '@nestjs/common'
import { TokensModule } from '../tokens/tokens.module'
import { AccountEventSender } from './account-event-sender'
import { AccountEventDispatcher } from './account-event.dispatcher'
import { AccountEventRepository } from './account-event.repository'
import { HttpAccountEventSender } from './http-account-event-sender'

@Module({})
export class AccountEventsModule {
  // override 给测试换假实现，同 EmailModule
  static forRoot(override?: AccountEventSender): DynamicModule {
    return {
      module: AccountEventsModule,
      global: true,
      imports: [TokensModule],
      providers: [
        override
          ? { provide: AccountEventSender, useValue: override }
          : // 构造参数是超时毫秒数，交给依赖注入会去找不存在的提供者
            { provide: AccountEventSender, useFactory: () => new HttpAccountEventSender() },
        AccountEventRepository,
        AccountEventDispatcher,
      ],
      exports: [AccountEventDispatcher],
    }
  }
}
