import { createHash, createPublicKey, generateKeyPairSync, verify } from 'node:crypto'
import { JwtService } from '@nestjs/jwt'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuthConfig } from '../../src/config'
import { ConfigError } from '../../src/config'
import { AccessTokenService } from '../../src/tokens/access-token.service'
import { loadKeys } from '../../src/tokens/keys'
import { captureOutput } from '../capture-output'
import { rsaPems } from '../keys-fixture'

const current = rsaPems()
const old = rsaPems()

function config(overrides: Partial<AuthConfig> = {}): AuthConfig {
  return {
    appEnv: 'production',
    siteOrigin: 'https://curryxu.com',
    signingPrivateKey: current.privateKey,
    extraPublicKeys: [],
    ...overrides,
  } as AuthConfig
}

// 按 RFC 7638 独立计算：必需成员按字典序、无空白
function thumbprint(publicPem: string): string {
  const { e, n } = createPublicKey(publicPem).export({ format: 'jwk' })
  return createHash('sha256').update(`{"e":"${e}","kty":"RSA","n":"${n}"}`).digest('base64url')
}

function failure(overrides: Partial<AuthConfig>): ConfigError {
  try {
    loadKeys(config(overrides))
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError)
    return error as ConfigError
  }
  throw new Error('应当抛 ConfigError')
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('启动时校验密钥与配置', () => {
  it('kid 为公钥的 RFC 7638 指纹', () => {
    const { signing, publicJwks } = loadKeys(config())
    expect(signing.kid).toBe(thumbprint(current.publicKey))
    expect(publicJwks.map((key) => key.kid)).toEqual([signing.kid])
  })

  const ec = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })
  const short = rsaPems(1024)
  const broken = (label: string) => `-----BEGIN ${label}-----\nbm90LWEta2V5\n-----END ${label}-----`

  it.each([
    ['非 RSA', ec.privateKey],
    ['少于 2048 位', short.privateKey],
    ['非法 PEM', broken('PRIVATE KEY')],
    ['公钥', current.publicKey],
  ])('签名私钥不合格（%s）时抛 ConfigError，且不含 PEM 内容', (_, pem) => {
    const { message, variables } = failure({ signingPrivateKey: pem })
    expect(variables).toEqual(['AUTH_SIGNING_PRIVATE_KEY'])
    expect(message).not.toContain(pem.split('\n')[1])
  })

  it.each([
    ['非 RSA', ec.publicKey],
    ['少于 2048 位', short.publicKey],
    ['非法 PEM', broken('PUBLIC KEY')],
    ['私钥', old.privateKey],
  ])('附加公钥不合格（%s）时抛 ConfigError，且不含 PEM 内容', (_, pem) => {
    const { message, variables } = failure({ extraPublicKeys: [old.publicKey, pem] })
    expect(variables).toEqual(['AUTH_EXTRA_PUBLIC_KEYS'])
    expect(message).not.toContain(pem.split('\n')[1])
  })

  it('生产环境没有签名私钥时抛 ConfigError', () => {
    expect(failure({ signingPrivateKey: undefined }).variables).toEqual([
      'AUTH_SIGNING_PRIVATE_KEY',
    ])
  })

  it('附加公钥支持零个或多个', () => {
    const another = rsaPems()
    const { publicJwks } = loadKeys(config({ extraPublicKeys: [old.publicKey, another.publicKey] }))
    expect(publicJwks.map((key) => key.kid)).toEqual(
      [current, old, another].map((pair) => thumbprint(pair.publicKey)),
    )
  })

  it('附加公钥与签名公钥重复时只公开一份', () => {
    const { publicJwks } = loadKeys(config({ extraPublicKeys: [current.publicKey] }))
    expect(publicJwks).toHaveLength(1)
  })

  it('本地环境自动生成临时密钥', () => {
    const output = captureOutput()
    const keys = loadKeys(config({ appEnv: 'local', signingPrivateKey: undefined }))
    expect(keys.publicJwks).toHaveLength(1)
    expect(keys.signing.privateKey.asymmetricKeyDetails?.modulusLength).toBe(2048)
    expect(output.text()).toContain('signing_key_ephemeral')
    expect(output.text()).not.toContain('PRIVATE KEY')
  })
})

describe('访问令牌的格式', () => {
  const now = new Date('2030-01-02T03:04:05.678Z')
  const issuedAt = Math.floor(now.getTime() / 1000)
  const service = new AccessTokenService(new JwtService(), loadKeys(config()), config(), {
    now: () => now,
  })

  function decode(token: string) {
    const [header, payload, signature] = token.split('.')
    const json = (part: string) =>
      JSON.parse(Buffer.from(part, 'base64url').toString()) as Record<string, unknown>
    const valid = verify(
      'RSA-SHA256',
      Buffer.from(`${header}.${payload}`),
      current.publicKey,
      Buffer.from(signature, 'base64url'),
    )
    return { header: json(header), payload: json(payload), valid }
  }

  it('用公钥可校验', async () => {
    const { header, payload, valid } = decode(
      await service.sign(
        { id: '7', nickname: '小明', nicknameRev: 0, language: null, languageRev: 0 },
        false,
      ),
    )
    expect(valid).toBe(true)
    expect(header).toEqual({ alg: 'RS256', typ: 'JWT', kid: thumbprint(current.publicKey) })
    expect(payload).toEqual({
      iss: 'https://curryxu.com',
      aud: 'curryxu',
      sub: '7',
      iat: issuedAt,
      exp: issuedAt + 900,
      nickname: '小明',
      nickname_rev: 0,
      language_rev: 0,
    })
  })

  it.each([null, ''])('没有昵称的账号（nickname=%j）', async (nickname) => {
    const { payload } = decode(
      await service.sign(
        { id: '7', nickname, nicknameRev: 0, language: null, languageRev: 0 },
        false,
      ),
    )
    expect(payload).not.toHaveProperty('nickname')
  })
})
