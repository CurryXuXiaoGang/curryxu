import 'reflect-metadata'
import { ConsoleLogger } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { ConfigError, loadDbConfig, loadTotpResetHash } from './config'
import { dataSourceOptions } from './database'
import { logFailure } from './logging'
import { TotpRepository } from './totp/totp.repository'

// 运维命令（infra/totp-reset.sh 用一次性任务运行）：验证器和恢复码都丢了时清掉一个账号的两步验证。
// 只收邮箱的 SHA-256，邮箱不进任务参数和日志。没有任何网络接口调用这里的逻辑
async function reset(): Promise<void> {
  const logger = new ConsoleLogger('TotpReset', { json: true })
  try {
    const emailHash = loadTotpResetHash(process.env)
    const dataSource = new DataSource(dataSourceOptions(loadDbConfig(process.env)))
    await dataSource.initialize()
    try {
      const totp = new TotpRepository(dataSource)
      const userId = await totp.findUserIdByEmailHash(emailHash)
      if (userId !== null && (await totp.clearByOperator(userId, new Date()))) {
        logger.log({ event: 'totp_cleared', userId })
      } else {
        logger.error({ event: 'totp_reset_failed', reason: 'account_not_found' })
        process.exitCode = 1
      }
    } finally {
      await dataSource.destroy()
    }
  } catch (error) {
    // 和 migrate.ts 一样：配置错误只记变量名，其他错误不记错误文字
    if (error instanceof ConfigError) {
      logger.error({ event: 'totp_reset_failed', variables: error.variables })
    } else {
      logFailure('totp_reset_failed', error)
    }
    process.exitCode = 1
  }
}

void reset()
