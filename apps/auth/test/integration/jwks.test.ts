import { createPublicKey, verify } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AccessTokenService } from '../../src/tokens/access-token.service'
import type { Jwk } from '../../src/tokens/keys'
import { captureOutput } from '../capture-output'
import { rsaPems } from '../keys-fixture'
import { startTestApp, type TestApp } from './harness'

const apps: TestApp[] = []

async function start(options?: Parameters<typeof startTestApp>[0]): Promise<TestApp> {
  const testApp = await startTestApp(options)
  apps.push(testApp)
  return testApp
}

async function publishedKeys(testApp: TestApp): Promise<Jwk[]> {
  const response = await testApp.http.get('/api/auth/jwks.json').expect(200)
  expect(Object.keys(response.body as object)).toEqual(['keys'])
  return (response.body as { keys: Jwk[] }).keys
}

afterAll(async () => {
  await Promise.all(apps.splice(0).map((testApp) => testApp.close()))
})

// 应用在 beforeAll 里启动：建库加冷启动可能超过单个用例的默认超时
describe('公开签名公钥', () => {
  const old = rsaPems()
  let single: TestApp
  let before: TestApp
  let after: TestApp

  beforeAll(async () => {
    single = await start()
    before = await start({ config: { signingPrivateKey: old.privateKey } })
    after = await start({
      config: { signingPrivateKey: rsaPems().privateKey, extraPublicKeys: [old.publicKey] },
    })
  })

  it('不泄露私钥', async () => {
    const keys = await publishedKeys(single)
    expect(keys).toHaveLength(1)
    expect(Object.keys(keys[0]).sort()).toEqual(['alg', 'e', 'kid', 'kty', 'n', 'use'])
    expect(keys[0]).toMatchObject({ kty: 'RSA', use: 'sig', alg: 'RS256' })
  })

  it('换密钥期间同时提供', async () => {
    const token = await before.app
      .get(AccessTokenService)
      .sign({ id: '7', nickname: null, nicknameRev: 0, language: null, languageRev: 0 }, false)
    const keys = await publishedKeys(after)

    expect(new Set(keys.map((key) => key.kid)).size).toBe(2)
    for (const key of keys) {
      expect(Object.keys(key).sort()).toEqual(['alg', 'e', 'kid', 'kty', 'n', 'use'])
    }
    const [header, payload, signature] = token.split('.')
    const { kid } = JSON.parse(Buffer.from(header, 'base64url').toString()) as { kid: string }
    const published = keys.find((key) => key.kid === kid)
    expect(published).toBeDefined()
    expect(
      verify(
        'RSA-SHA256',
        Buffer.from(`${header}.${payload}`),
        createPublicKey({ key: { ...(published as Jwk) }, format: 'jwk' }),
        Buffer.from(signature, 'base64url'),
      ),
    ).toBe(true)
  })
})

describe('启动时校验密钥与配置', () => {
  let testApp: TestApp
  let logged: string

  beforeAll(async () => {
    const output = captureOutput()
    testApp = await start({ config: { appEnv: 'local', signingPrivateKey: undefined } })
    logged = output.text()
    vi.restoreAllMocks()
  })

  it('本地环境自动生成临时密钥', async () => {
    expect(await publishedKeys(testApp)).toHaveLength(1)
    expect(logged).toContain('signing_key_ephemeral')
  })
})
