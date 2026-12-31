import { createPublicKey } from 'node:crypto'
import { JwtService } from '@nestjs/jwt'
import { describe, expect, it } from 'vitest'
import type { AuthConfig } from '../../src/config'
import { EventTokenService } from '../../src/tokens/event-token.service'
import { loadKeys } from '../../src/tokens/keys'
import { rsaPems } from '../keys-fixture'

const config = {
  appEnv: 'production',
  siteOrigin: 'https://curryxu.com',
  signingPrivateKey: rsaPems().privateKey,
  extraPublicKeys: [],
} as unknown as AuthConfig

const keys = loadKeys(config)
const jwt = new JwtService()
const event = { id: '11111111-1111-4111-8111-111111111111', userId: '7' }

// 按秘书的做法校验：只凭公钥接口里同一 kid 的公钥
async function verify(token: string, now: Date) {
  const { header } = jwt.decode<{ header: { alg: string; kid: string } }>(token, { complete: true })
  const jwk = keys.publicJwks.find((key) => key.kid === header.kid)
  expect(jwk).toBeDefined()
  const claims = await jwt.verifyAsync<Record<string, unknown> & { iat: number; exp: number }>(
    token,
    {
      publicKey: createPublicKey({ key: { ...jwk! }, format: 'jwk' }),
      algorithms: ['RS256'],
      clockTimestamp: Math.floor(now.getTime() / 1000),
    },
  )
  return { header, claims }
}

describe('通知令牌与访问令牌互不通用', () => {
  it('通知令牌与访问令牌互不通用：秘书能校验', async () => {
    let now = new Date('2030-01-02T03:04:05.678Z')
    const service = new EventTokenService(jwt, keys, config, { now: () => now })
    const seconds = Math.floor(now.getTime() / 1000)

    const first = await verify(await service.sign(event, 'mysecretary-events'), now)

    expect(first.header).toMatchObject({ alg: 'RS256', kid: keys.signing.kid })
    expect(first.claims).toStrictEqual({
      iss: 'https://curryxu.com',
      aud: 'mysecretary-events',
      sub: '7',
      jti: event.id,
      type: 'account.deleted',
      iat: seconds,
      exp: seconds + 300,
    })

    now = new Date(now.getTime() + 30_000)
    const second = await verify(await service.sign(event, 'mysecretary-events'), now)

    expect(second.claims.jti).toBe(first.claims.jti)
    expect(second.claims.iat).toBe(first.claims.iat + 30)
    expect(second.claims.exp - second.claims.iat).toBe(300)
  })

  it('通知令牌与访问令牌互不通用：受众按目标给', async () => {
    const now = new Date('2030-01-02T03:04:05.678Z')
    const service = new EventTokenService(jwt, keys, config, { now: () => now })

    const { claims } = await verify(await service.sign(event, 'blog-events'), now)

    expect(claims).toMatchObject({ aud: 'blog-events', sub: '7', jti: event.id })
    expect(claims.exp - claims.iat).toBe(300)
  })
})
