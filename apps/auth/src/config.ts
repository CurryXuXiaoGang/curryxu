import { createPrivateKey, createPublicKey, type KeyObject, randomBytes } from 'node:crypto'

export const AUTH_CONFIG = Symbol('AUTH_CONFIG')

export interface AuthConfig {
  appEnv: 'production' | 'local'
  port: number
  siteOrigin: string
  secretaryOrigin: string
  blogOrigin: string
  cookieDomain?: string
  db: {
    host: string
    port: number
    name: string
    user: string
    password: string
    ssl: boolean
  }
  emailProvider: 'ses' | 'mock'
  sesRegion?: string
  sesFrom?: string
  emailDailyLimit: number
  signingPrivateKey?: string
  extraPublicKeys: string[]
  codeHmacSecret: string
  originSecrets: string[]
  /** 加密验证器密钥用，64 位十六进制 */
  totpKey: string
  /** 后台只给这个账号；没配时后台对所有人关着 */
  ownerAccountId?: string
}

// 只带变量名：错误会进日志，值里可能有密钥
export class ConfigError extends Error {
  constructor(readonly variables: string[]) {
    super(`配置不合格：${variables.join(', ')}`)
    this.name = 'ConfigError'
  }
}

const PRODUCTION_COOKIE_DOMAIN = 'curryxu.com'
const MIN_SECRET_LENGTH = 32
const TOTP_KEY = /^[0-9a-f]{64}$/i
const ACCOUNT_ID = /^[1-9]\d{0,18}$/
const PEM_BLOCK = /-----BEGIN [^-]+-----[^-]+-----END [^-]+-----/g
const PUBLIC_KEY_HEADER = '-----BEGIN PUBLIC KEY-----'
const MIN_RSA_BITS = 2048

// 解析错误一律吞掉：原始错误不能带着密钥内容往外走
function rsaKey(parse: () => KeyObject): KeyObject | undefined {
  try {
    const key = parse()
    const bits = key.asymmetricKeyDetails?.modulusLength ?? 0
    return key.asymmetricKeyType === 'rsa' && bits >= MIN_RSA_BITS ? key : undefined
  } catch {
    return undefined
  }
}

export function parseSigningKey(pem: string): KeyObject | undefined {
  return rsaKey(() => createPrivateKey(pem))
}

// createPublicKey 也接受私钥（从中推出公钥），所以要先看标签，免得私钥被放进公钥配置
export function parsePublicKey(pem: string): KeyObject | undefined {
  if (!pem.startsWith(PUBLIC_KEY_HEADER)) return undefined
  return rsaKey(() => createPublicKey(pem))
}

// 只有明确写 local 才放松检查，漏配或写错都按生产处理
function appEnvOf(env: NodeJS.ProcessEnv): AuthConfig['appEnv'] {
  return env.APP_ENV === 'local' ? 'local' : 'production'
}

function optional(env: NodeJS.ProcessEnv, name: string): string | undefined {
  const value = env[name]
  return value?.trim() ? value : undefined
}

function integer(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  { min, max }: { min: number; max: number },
  invalid: string[],
): number {
  const raw = optional(env, name)
  if (raw === undefined) return fallback
  const value = /^\d+$/.test(raw) ? Number(raw) : NaN
  if (!(value >= min && value <= max)) invalid.push(name)
  return value
}

function origin(env: NodeJS.ProcessEnv, name: string, invalid: string[]): string {
  const value = env[name] ?? ''
  const url = URL.parse(value)
  const protocols = appEnvOf(env) === 'production' ? ['https:'] : ['https:', 'http:']
  // 与 url.origin 全等，即没有路径、结尾斜杠、默认端口等写法差异，可直接和请求头比较
  if (!url || url.origin !== value || !protocols.includes(url.protocol)) invalid.push(name)
  return value
}

function database(env: NodeJS.ProcessEnv, invalid: string[]): AuthConfig['db'] {
  const production = appEnvOf(env) === 'production'
  // 默认值只给本机用：生产漏配时要拒绝启动，而不是连到 localhost
  const required = (name: string, value: string | undefined, localDefault: string): string => {
    if (production && !value) invalid.push(name)
    return value || localDefault
  }
  return {
    host: required('DB_HOST', optional(env, 'DB_HOST'), 'localhost'),
    port: integer(env, 'DB_PORT', 5432, { min: 1, max: 65535 }, invalid),
    name: required('DB_NAME', optional(env, 'DB_NAME'), 'curryxu_auth'),
    user: required('DB_USER', optional(env, 'DB_USER'), 'curryxu'),
    // 密码原样使用，不按空白处理
    password: required('DB_PASSWORD', env.DB_PASSWORD, ''),
    ssl: production,
  }
}

export function loadDbConfig(env: NodeJS.ProcessEnv): AuthConfig['db'] {
  const invalid: string[] = []
  const db = database(env, invalid)
  if (invalid.length) throw new ConfigError(invalid)
  return db
}

// 只给运维任务 totp-reset.ts 用，由 infra/totp-reset.sh 启动任务时传入
export function loadTotpResetHash(env: NodeJS.ProcessEnv): string {
  const value = env.TOTP_RESET_EMAIL_SHA256 ?? ''
  if (!/^[0-9a-f]{64}$/.test(value)) throw new ConfigError(['TOTP_RESET_EMAIL_SHA256'])
  return value
}

export function loadConfig(env: NodeJS.ProcessEnv): AuthConfig {
  const invalid: string[] = []
  const appEnv = appEnvOf(env)
  const production = appEnv === 'production'

  const required = (name: string, needed: boolean): string | undefined => {
    const value = optional(env, name)
    if (needed && value === undefined) invalid.push(name)
    return value
  }

  const provider = optional(env, 'EMAIL_PROVIDER') ?? 'ses'
  if (provider !== 'ses' && (provider !== 'mock' || production)) invalid.push('EMAIL_PROVIDER')
  const emailProvider = provider === 'mock' ? 'mock' : 'ses'

  const cookieDomain = optional(env, 'AUTH_COOKIE_DOMAIN')
  if (production && cookieDomain !== PRODUCTION_COOKIE_DOMAIN) invalid.push('AUTH_COOKIE_DOMAIN')

  const hmac = required('AUTH_CODE_HMAC_SECRET', production)
  if (hmac !== undefined && hmac.length < MIN_SECRET_LENGTH) {
    invalid.push('AUTH_CODE_HMAC_SECRET')
  }

  const totpKey = required('AUTH_TOTP_KEY', production)
  if (totpKey !== undefined && !TOTP_KEY.test(totpKey)) invalid.push('AUTH_TOTP_KEY')

  const originSecrets = (env.AUTH_ORIGIN_SECRETS ?? '')
    .split(',')
    .map((secret) => secret.trim())
    .filter(Boolean)
  const tooShort = originSecrets.some((secret) => secret.length < MIN_SECRET_LENGTH)
  if (tooShort || (production && originSecrets.length === 0)) invalid.push('AUTH_ORIGIN_SECRETS')

  const extraKeys = env.AUTH_EXTRA_PUBLIC_KEYS ?? ''
  // 块外还有内容说明配错了，悄悄丢掉会让轮换中的公钥消失
  const extraPublicKeys = extraKeys.match(PEM_BLOCK) ?? []
  if (extraKeys.replace(PEM_BLOCK, '').trim() || !extraPublicKeys.every(parsePublicKey)) {
    invalid.push('AUTH_EXTRA_PUBLIC_KEYS')
  }

  const signingPrivateKey = required('AUTH_SIGNING_PRIVATE_KEY', production)
  if (signingPrivateKey !== undefined && !parseSigningKey(signingPrivateKey)) {
    invalid.push('AUTH_SIGNING_PRIVATE_KEY')
  }

  const ownerAccountId = optional(env, 'AUTH_OWNER_ACCOUNT_ID')?.trim()
  if (ownerAccountId !== undefined && !ACCOUNT_ID.test(ownerAccountId)) {
    invalid.push('AUTH_OWNER_ACCOUNT_ID')
  }

  const config: AuthConfig = {
    appEnv,
    port: integer(env, 'PORT', 4000, { min: 0, max: 65535 }, invalid),
    siteOrigin: origin(env, 'AUTH_SITE_ORIGIN', invalid),
    secretaryOrigin: origin(env, 'AUTH_SECRETARY_ORIGIN', invalid),
    blogOrigin: origin(env, 'AUTH_BLOG_ORIGIN', invalid),
    cookieDomain,
    db: database(env, invalid),
    emailProvider,
    sesRegion: required('SES_REGION', emailProvider === 'ses'),
    sesFrom: required('SES_FROM_ADDRESS', emailProvider === 'ses'),
    emailDailyLimit: integer(
      env,
      'AUTH_EMAIL_DAILY_LIMIT',
      200,
      { min: 1, max: Number.MAX_SAFE_INTEGER },
      invalid,
    ),
    signingPrivateKey,
    extraPublicKeys,
    codeHmacSecret: hmac ?? randomBytes(32).toString('hex'),
    originSecrets,
    totpKey: totpKey ?? randomBytes(32).toString('hex'),
    ownerAccountId,
  }
  if (invalid.length) throw new ConfigError(invalid)
  return config
}
