import { createHash, createPublicKey, generateKeyPairSync, type KeyObject } from 'node:crypto'
import { type AuthConfig, ConfigError, parsePublicKey, parseSigningKey } from '../config'
import { logger } from '../logging'

export const KEY_SET = Symbol('KEY_SET')

export interface Jwk {
  kty: 'RSA'
  n: string
  e: string
  kid: string
  use: 'sig'
  alg: 'RS256'
}

export interface KeySet {
  signing: { kid: string; privateKey: KeyObject }
  publicJwks: Jwk[]
}

// 只挑公开成员逐个写出，私钥参数没有机会混进公钥接口
function toJwk(publicKey: KeyObject): Jwk {
  const { n, e } = publicKey.export({ format: 'jwk' }) as { n: string; e: string }
  // RFC 7638：必需成员按字典序序列化后取 SHA-256
  const kid = createHash('sha256')
    .update(JSON.stringify({ e, kty: 'RSA', n }))
    .digest('base64url')
  return { kty: 'RSA', n, e, kid, use: 'sig', alg: 'RS256' }
}

function signingKey({ appEnv, signingPrivateKey }: AuthConfig): KeyObject {
  if (signingPrivateKey === undefined && appEnv === 'local') {
    logger.warn({ event: 'signing_key_ephemeral' }, 'Tokens')
    return generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey
  }
  const key = parseSigningKey(signingPrivateKey ?? '')
  if (!key) throw new ConfigError(['AUTH_SIGNING_PRIVATE_KEY'])
  return key
}

export function loadKeys(config: AuthConfig): KeySet {
  const privateKey = signingKey(config)
  const current = toJwk(createPublicKey(privateKey))
  const extra = config.extraPublicKeys.map((pem) => {
    const key = parsePublicKey(pem)
    if (!key) throw new ConfigError(['AUTH_EXTRA_PUBLIC_KEYS'])
    return toJwk(key)
  })
  const byKid = new Map([current, ...extra].map((jwk) => [jwk.kid, jwk]))
  return { signing: { kid: current.kid, privateKey }, publicJwks: [...byKid.values()] }
}
