import { createPublicKey } from 'node:crypto'
import { JwtService } from '@nestjs/jwt'
import { describe, expect, it } from 'vitest'
import { SITE_TARGETS } from '../../src/admin/site-targets'
import { EVENT_TARGETS } from '../../src/account-events/event-targets'
import type { AuthConfig } from '../../src/config'
import { loadKeys } from '../../src/tokens/keys'
import { OwnerTokenService } from '../../src/tokens/owner-token.service'
import { rsaPems } from '../keys-fixture'

const config = {
  appEnv: 'production',
  siteOrigin: 'https://curryxu.com',
  signingPrivateKey: rsaPems().privateKey,
  extraPublicKeys: [],
} as unknown as AuthConfig

const keys = loadKeys(config)
const jwt = new JwtService()
const NOW = new Date('2030-01-02T03:04:05.678Z')
const SECONDS = Math.floor(NOW.getTime() / 1000)
const service = new OwnerTokenService(jwt, keys, config, { now: () => NOW })
const later = (seconds: number) => new Date(NOW.getTime() + seconds * 1000)

interface Receiver {
  audience: string
  owner: string
  now: Date
}

// 按数据约定 0.3 写的子站校验：两个子站照同一份约定实现
async function receive(token: string, { audience, owner, now }: Receiver) {
  const kid = jwt.decode<{ header: { kid: string } }>(token, { complete: true }).header.kid
  const jwk = keys.publicJwks.find((key) => key.kid === kid)
  if (!jwk) return 401
  try {
    const claims = await jwt.verifyAsync<Record<string, unknown>>(token, {
      publicKey: createPublicKey({ key: { ...jwk }, format: 'jwk' }),
      algorithms: ['RS256'],
      issuer: config.siteOrigin,
      audience,
      clockTolerance: 30,
      clockTimestamp: Math.floor(now.getTime() / 1000),
    })
    if (typeof claims.exp !== 'number' || claims.type !== 'owner.query') return 401
    return claims.sub === owner ? 200 : 403
  } catch {
    return 401
  }
}

const SECRETARY = SITE_TARGETS.secretary.audience
const BLOG = SITE_TARGETS.blog.audience

describe('向子站取数用专用的短令牌', () => {
  it('载荷只有这几项，60 秒有效', async () => {
    const token = await service.sign('7', SECRETARY)
    const { header, payload } = jwt.decode<{ header: object; payload: object }>(token, {
      complete: true,
    })

    expect(header).toMatchObject({ alg: 'RS256', kid: keys.signing.kid })
    expect(payload).toStrictEqual({
      iss: 'https://curryxu.com',
      aud: 'mysecretary-owner',
      type: 'owner.query',
      sub: '7',
      iat: SECONDS,
      exp: SECONDS + 60,
    })
  })

  it('两个站的受众互不相同，也和访问令牌、注销通知的不同', () => {
    const audiences = [
      SECRETARY,
      BLOG,
      'curryxu',
      ...Object.values(EVENT_TARGETS).map((target) => target.audience),
    ]
    expect(new Set(audiences).size).toBe(audiences.length)
    expect([SECRETARY, BLOG]).toEqual(['mysecretary-owner', 'blog-owner'])
  })

  it('对的站接受', async () => {
    const token = await service.sign('7', BLOG)
    expect(await receive(token, { audience: BLOG, owner: '7', now: NOW })).toBe(200)
  })

  it.each([
    [SECRETARY, BLOG],
    [BLOG, SECRETARY],
  ])('给 %s 的令牌拿去问 %s：401', async (signed, asked) => {
    const token = await service.sign('7', signed)
    expect(await receive(token, { audience: asked, owner: '7', now: NOW })).toBe(401)
  })

  it('签出超过 90 秒：401', async () => {
    const token = await service.sign('7', BLOG)
    expect(await receive(token, { audience: BLOG, owner: '7', now: later(89) })).toBe(200)
    expect(await receive(token, { audience: BLOG, owner: '7', now: later(91) })).toBe(401)
  })

  it('主体不是接收方配置的站长：403', async () => {
    const token = await service.sign('7', BLOG)
    expect(await receive(token, { audience: BLOG, owner: '8', now: NOW })).toBe(403)
  })
})
