import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Injectable, Logger, Module, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { DataSource, type DataSourceOptions } from 'typeorm'
import { AUTH_CONFIG, type AuthConfig } from './config'
import { DatabaseRepository } from './database.repository'
import { EmailQuota } from './entities/email-quota.entity'
import { Session } from './entities/session.entity'
import { User } from './entities/user.entity'
import { VerificationCode } from './entities/verification-code.entity'
import { Init1766620800000 } from './migrations/1766620800000-init'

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
    entities: [User, VerificationCode, Session, EmailQuota],
    migrations: [Init1766620800000],
    synchronize: false,
    logging: false,
    connectTimeoutMS: TIMEOUT_MS,
  }
}

// 启动时数据库连不上不能让进程退出（/healthz 要照常），所以连接放到后台重试
@Injectable()
class DatabaseConnector implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseConnector.name)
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
      // 只记错误码：错误文字里可能带连接参数
      const code = (error as { code?: unknown }).code
      this.logger.warn({ event: 'database_connect_failed', code })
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
