import { createApp } from './app.setup'
import type { AuthConfig } from './config'

// 这里只取启动所需的最少几项，还没有校验
function readConfig(env: NodeJS.ProcessEnv): AuthConfig {
  const appEnv = env.APP_ENV === 'local' ? 'local' : 'production'
  return {
    appEnv,
    port: Number(env.PORT ?? 4000),
    siteOrigin: env.AUTH_SITE_ORIGIN ?? '',
    secretaryOrigin: env.AUTH_SECRETARY_ORIGIN ?? '',
    blogOrigin: env.AUTH_BLOG_ORIGIN ?? '',
    db: {
      host: env.DB_HOST ?? 'localhost',
      port: Number(env.DB_PORT ?? 5432),
      name: env.DB_NAME ?? 'curryxu_auth',
      user: env.DB_USER ?? 'curryxu',
      password: env.DB_PASSWORD ?? '',
      ssl: appEnv === 'production',
    },
    emailProvider: env.EMAIL_PROVIDER === 'mock' ? 'mock' : 'ses',
    emailDailyLimit: 200,
    extraPublicKeys: [],
    codeHmacSecret: '',
    originSecrets: [],
  }
}

async function bootstrap(): Promise<void> {
  const config = readConfig(process.env)
  const app = await createApp(config)
  app.enableShutdownHooks()
  await app.listen(config.port)
}

void bootstrap()
