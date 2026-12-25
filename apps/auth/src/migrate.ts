import 'reflect-metadata'
import { ConsoleLogger } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { ConfigError, loadDbConfig } from './config'
import { dataSourceOptions } from './database'
import { logFailure } from './logging'

async function migrate(): Promise<void> {
  const logger = new ConsoleLogger('Migrate', { json: true })
  try {
    const dataSource = new DataSource(dataSourceOptions(loadDbConfig(process.env)))
    await dataSource.initialize()
    try {
      const applied = await dataSource.runMigrations()
      logger.log({ event: 'migrations_applied', names: applied.map((m) => m.name) })
    } finally {
      await dataSource.destroy()
    }
  } catch (error) {
    // 配置错误只记变量名；其他错误交给 logFailure，不记错误文字（可能带连接参数）
    if (error instanceof ConfigError) {
      logger.error({ event: 'migrate_failed', variables: error.variables })
    } else {
      logFailure('migrate_failed', error)
    }
    process.exitCode = 1
  }
}

void migrate()
