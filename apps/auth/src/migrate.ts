import 'reflect-metadata'
import { ConsoleLogger } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { ConfigError, loadDbConfig } from './config'
import { dataSourceOptions } from './database'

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
    // 只记错误码和变量名：错误文字里可能带连接参数
    const code = (error as { code?: unknown }).code
    const variables = error instanceof ConfigError ? error.variables : undefined
    logger.error({ event: 'migrate_failed', code, variables })
    process.exitCode = 1
  }
}

void migrate()
