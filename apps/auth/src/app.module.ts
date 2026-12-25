import { type DynamicModule, Global, Module } from '@nestjs/common'
import { CLOCK, type Clock } from './clock'
import { AUTH_CONFIG, type AuthConfig } from './config'
import { DatabaseModule } from './database'
import { HealthController } from './health.controller'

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
  static forRoot(config: AuthConfig, clock: Clock): DynamicModule {
    return {
      module: AppModule,
      imports: [CoreModule.forRoot(config, clock), DatabaseModule],
      controllers: [HealthController],
    }
  }
}
