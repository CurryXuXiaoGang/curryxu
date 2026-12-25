import { createApp } from './app.setup'
import { ConfigError, loadConfig, type AuthConfig } from './config'
import { logger } from './logging'

function readConfig(): AuthConfig {
  try {
    return loadConfig(process.env)
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error
    logger.error({ event: 'config_invalid', variables: error.variables }, undefined, 'Bootstrap')
    process.exit(1)
  }
}

async function bootstrap(): Promise<void> {
  const config = readConfig()
  const app = await createApp(config)
  app.enableShutdownHooks()
  await app.listen(config.port)
}

void bootstrap()
