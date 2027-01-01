import { type DynamicModule, Global, Module, type Type } from '@nestjs/common'
import { ScheduleModule } from '@nestjs/schedule'
import type { AccountEventSender } from './account-events/account-event-sender'
import { AdminModule } from './admin/admin.module'
import type { SiteClient } from './admin/site-client'
import { AccountEventsModule } from './account-events/account-events.module'
import { AuthModule } from './auth/auth.module'
import { CLOCK, type Clock } from './clock'
import { AUTH_CONFIG, type AuthConfig } from './config'
import { DatabaseModule } from './database'
import type { EmailSender } from './email/email-sender'
import { EmailModule } from './email/email.module'
import { HealthController } from './health.controller'
import { HealthService } from './health.service'
import { LegalModule } from './legal/legal.module'
import { TokensModule } from './tokens/tokens.module'

@Global()
@Module({})
class CoreModule {
  static forRoot(config: AuthConfig, clock: Clock): DynamicModule {
    return {
      module: CoreModule,
      providers: [
        { provide: AUTH_CONFIG, useValue: config },
        { provide: CLOCK, useValue: clock },
      ],
      exports: [AUTH_CONFIG, CLOCK],
    }
  }
}

@Module({})
export class AppModule {
  static forRoot(
    config: AuthConfig,
    clock: Clock,
    extraModules: Type[] = [],
    emailSender?: EmailSender,
    eventSender?: AccountEventSender,
    siteClient?: SiteClient,
  ): DynamicModule {
    return {
      module: AppModule,
      imports: [
        CoreModule.forRoot(config, clock),
        DatabaseModule,
        ScheduleModule.forRoot(),
        EmailModule.forRoot(emailSender),
        AccountEventsModule.forRoot(eventSender),
        AuthModule,
        LegalModule,
        AdminModule.forRoot(siteClient),
        TokensModule,
        ...extraModules,
      ],
      controllers: [HealthController],
      providers: [HealthService],
    }
  }
}
