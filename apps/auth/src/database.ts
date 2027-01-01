import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Injectable, Module, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { DataSource, type DataSourceOptions } from 'typeorm'
import { AUTH_CONFIG, type AuthConfig } from './config'
import { DatabaseRepository } from './database.repository'
import { AccountEvent } from './entities/account-event.entity'
import { EmailQuota } from './entities/email-quota.entity'
import { RecoveryCode } from './entities/recovery-code.entity'
import { Session } from './entities/session.entity'
import { UserTotp } from './entities/user-totp.entity'
import { User } from './entities/user.entity'
import { VerificationCode } from './entities/verification-code.entity'
import { logFailure } from './logging'
import { Init1766620800000 } from './migrations/1766620800000-init'
import { AccountEvents1766707200000 } from './migrations/1766707200000-account-events'
import { Totp1766793600000 } from './migrations/1766793600000-totp'
import { NicknameRev1766880000000 } from './migrations/1766880000000-nickname-rev'
import { UserLanguage1766966400000 } from './migrations/1766966400000-user-language'
import { LanguageRev1767052800000 } from './migrations/1767052800000-language-rev'
import { UsersCreatedAt1767139200000 } from './migrations/1767139200000-users-created-at'

const RETRY_MS = 5_000
const TIMEOUT_MS = 5_000
// 镜像里证书在 /app/certs，本文件编译后在 /app/dist
const RDS_CA_PATH = join(__dirname, '..', 'certs', 'rds-global-bundle.pem')

export function dataSourceOptions(db: AuthConfig['db']): DataSourceOptions {
  return {
    type: 'postgres',
    host: db.host,
    port: db.port,
    username: db.user,
    password: db.password,
    database: db.name,
    ssl: db.ssl ? { ca: readFileSync(RDS_CA_PATH, 'utf8'), rejectUnauthorized: true } : false,
    entities: [User, VerificationCode, Session, EmailQuota, AccountEvent, UserTotp, RecoveryCode],
    migrations: [
      Init1766620800000,
      AccountEvents1766707200000,
      Totp1766793600000,
      NicknameRev1766880000000,
      UserLanguage1766966400000,
      LanguageRev1767052800000,
      UsersCreatedAt1767139200000,
    ],
    synchronize: false,
    logging: false,
    connectTimeoutMS: TIMEOUT_MS,
  }
}

// 启动时数据库连不上不能让进程退出（/healthz 要照常），所以连接放到后台重试
@Injectable()
class DatabaseConnector implements OnModuleInit, OnModuleDestroy {
  private attempt: Promise<void> = Promise.resolve()
  private timer?: NodeJS.Timeout
  private stopped = false

  constructor(private readonly dataSource: DataSource) {}

  onModuleInit(): void {
    this.attempt = this.connect()
  }

  // 等进行中的连接结束，随后 TypeOrmModule 才能把它关掉
  async onModuleDestroy(): Promise<void> {
    this.stopped = true
    clearTimeout(this.timer)
    await this.attempt
  }

  private async connect(): Promise<void> {
    try {
      await this.dataSource.initialize()
    } catch (error) {
      // logFailure 不记错误文字：里面可能带连接参数
      logFailure('database_connect_failed', error)
      if (!this.stopped) {
        this.timer = setTimeout(() => (this.attempt = this.connect()), RETRY_MS)
      }
    }
  }
}

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [AUTH_CONFIG],
      useFactory: (config: AuthConfig) => ({
        ...dataSourceOptions(config.db),
        // 只限服务进程的查询；迁移命令用 dataSourceOptions，不受限
        extra: { query_timeout: TIMEOUT_MS },
        manualInitialization: true,
      }),
    }),
  ],
  providers: [DatabaseConnector, DatabaseRepository],
  exports: [DatabaseRepository],
})
export class DatabaseModule {}
