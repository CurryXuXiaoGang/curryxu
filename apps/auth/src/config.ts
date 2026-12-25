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
}
