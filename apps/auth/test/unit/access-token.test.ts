import { createHmac, sign } from 'node:crypto'
import { JwtService } from '@nestjs/jwt'
import { describe, expect, it } from 'vitest'
import type { AuthConfig } from '../../src/config'
import { AccessTokenService } from '../../src/tokens/access-token.service'
import { loadKeys } from '../../src/tokens/keys'
import { rsaPems } from '../keys-fixture'

const current = rsaPems()
const other = rsaPems()
const config = {
  appEnv: 'production',
  siteOrigin: 'https://curryxu.com',
  signingPrivateKey: current.privateKey,
  extraPublicKeys: [],
} as unknown as AuthConfig

const now = new Date('2030-01-02T03:04:05.678Z')
const seconds = Math.floor(now.getTime() / 1000)
const keys = loadKeys(config)
const service = new AccessTokenService(new JwtService(), keys, config, { now: () => now })

const HEADER = { alg: 'RS256', typ: 'JWT', kid: keys.signing.kid }
const CLAIMS = { iss: config.siteOrigin, aud: 'curryxu', sub: '7', exp: seconds + 900 }

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

// 手工拼令牌：签发方法造不出缺字段、换算法之类的坏令牌
function forge(
  claims: object = {},
  header: object = {},
  signer = (input: string) =>
    sign('RSA-SHA256', Buffer.from(input), current.privateKey).toString('base64url'),
): string {
  const input = `${encode({ ...HEADER, ...header })}.${encode({ ...CLAIMS, ...claims })}`
  return `${input}.${signer(input)}`
}

describe('App 确认新版协议：令牌校验', () => {
  it('App 确认新版协议：令牌校验，自己签发的令牌返回用户编号', async () => {
    const token = await service.sign(
      { id: '7', nickname: '小明', nicknameRev: 0, language: null, languageRev: 0 },
      false,
    )
    expect(await service.verify(token)).toEqual({ userId: '7' })
  })

  it('App 确认新版协议：令牌校验，过期 29 秒仍通过', async () => {
    expect(await service.verify(forge({ exp: seconds - 29 }))).toEqual({ userId: '7' })
  })

  it('App 确认新版协议：令牌校验，附加公钥对应私钥签的令牌仍通过（换钥期间）', async () => {
    const rotating = { ...config, extraPublicKeys: [other.publicKey] }
    const rotated = new AccessTokenService(new JwtService(), loadKeys(rotating), rotating, {
      now: () => now,
    })
    const kid = loadKeys({ ...config, signingPrivateKey: other.privateKey }).signing.kid
    const token = forge({}, { kid }, (input) =>
      sign('RSA-SHA256', Buffer.from(input), other.privateKey).toString('base64url'),
    )
    expect(await rotated.verify(token)).toEqual({ userId: '7' })
  })

  const [header, , signature] = forge().split('.')

  it.each([
    ['过期 31 秒', forge({ exp: seconds - 31 })],
    [
      '另一把私钥签的',
      forge({}, {}, (input) =>
        sign('RSA-SHA256', Buffer.from(input), other.privateKey).toString('base64url'),
      ),
    ],
    ['改过载荷', `${header}.${encode({ ...CLAIMS, sub: '8' })}.${signature}`],
    ['受众是秘书事件', forge({ aud: 'mysecretary-events' })],
    ['受众是博客事件', forge({ aud: 'blog-events' })],
    ['签发方不对', forge({ iss: 'https://evil.example' })],
    ['alg 为 none', forge({}, { alg: 'none' }, () => '')],
    [
      '用公钥做 HS256',
      forge({}, { alg: 'HS256' }, (input) =>
        createHmac('sha256', current.publicKey).update(input).digest('base64url'),
      ),
    ],
    ['未知 kid', forge({}, { kid: 'unknown' })],
    ['缺少 exp', forge({ exp: undefined })],
    ['缺少 sub', forge({ sub: undefined })],
    ['sub 是数字', forge({ sub: 7 })],
    ['空串', ''],
    ['不是令牌', 'abc'],
  ])('App 确认新版协议：令牌校验，%s 返回 null', async (_name, token) => {
    expect(await service.verify(token)).toBeNull()
  })
})

describe('访问令牌带昵称修改次数', () => {
  it.each([
    ['从未改过', 0],
    ['改过之后续期', 2],
  ])('访问令牌带昵称修改次数：%s 时 nickname_rev 为 %i', async (_name, nicknameRev) => {
    const token = await service.sign(
      { id: '7', nickname: null, nicknameRev, language: null, languageRev: 0 },
      false,
    )
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as object
    expect(claims).toHaveProperty('nickname_rev', nicknameRev)
  })
})

describe('访问令牌带账号语言', () => {
  const claimsOf = async (language: 'zh' | 'en' | null | undefined, languageRev: number) => {
    const token = await service.sign(
      // 刚插入的账号行上 language 是 undefined
      { id: '7', nickname: null, nicknameRev: 0, language: language as 'en' | null, languageRev },
      false,
    )
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as object
  }

  it('访问令牌带账号语言：记过语言', async () => {
    expect(await claimsOf('en', 2)).toMatchObject({ language: 'en', language_rev: 2 })
  })

  it.each([null, undefined])('访问令牌带账号语言：没记过语言（%s）', async (language) => {
    const claims = await claimsOf(language, 0)
    expect(claims).toHaveProperty('language_rev', 0)
    expect(claims).not.toHaveProperty('language')
  })
})

describe('访问令牌的格式', () => {
  const claimsOf = async (mfa: boolean) => {
    const token = await service.sign(
      { id: '7', nickname: null, nicknameRev: 0, language: null, languageRev: 0 },
      mfa,
    )
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as object
  }

  it('两步验证声明：通过两步验证时 amr 为 pwd、otp、mfa', async () => {
    expect(await claimsOf(true)).toHaveProperty('amr', ['pwd', 'otp', 'mfa'])
  })

  it('两步验证声明：没通过时没有 amr', async () => {
    expect(await claimsOf(false)).not.toHaveProperty('amr')
  })
})
