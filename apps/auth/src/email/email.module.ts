import { type DynamicModule, Module } from '@nestjs/common'
import { AUTH_CONFIG } from '../config'
import { EmailSender } from './email-sender'
import { createEmailSender } from './email-sender.factory'

@Module({})
export class EmailModule {
  // override 给测试换假实现；给了它就不构造真的发信器
  static forRoot(override?: EmailSender): DynamicModule {
    return {
      module: EmailModule,
      global: true,
      providers: [
        override
          ? { provide: EmailSender, useValue: override }
          : { provide: EmailSender, useFactory: createEmailSender, inject: [AUTH_CONFIG] },
      ],
      exports: [EmailSender],
    }
  }
}
