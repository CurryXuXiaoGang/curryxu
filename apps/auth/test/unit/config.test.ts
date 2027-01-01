import { execFileSync, spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer, type AddressInfo } from 'node:net'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest'
import { ConfigError, loadConfig, loadDbConfig } from '../../src/config'
import { createDatabase } from '../integration/harness'
import { rsaPems } from '../keys-fixture'

const keyPair = rsaPems()
const PRIVATE_KEY = keyPair.privateKey
const HMAC_SECRET = randomBytes(32).toString('hex')
const ORIGIN_SECRET = randomBytes(16).toString('hex')
const TOTP_KEY = randomBytes(32).toString('hex')

const production: NodeJS.ProcessEnv = {
  APP_ENV: 'production',
  AUTH_SITE_ORIGIN: 'https://curryxu.com',
  AUTH_SECRETARY_ORIGIN: 'https://mysecretary.curryxu.com',
  AUTH_BLOG_ORIGIN: 'https://blog.curryxu.com',
  AUTH_COOKIE_DOMAIN: 'curryxu.com',
  EMAIL_PROVIDER: 'ses',
  SES_REGION: 'ap-southeast-1',
  SES_FROM_ADDRESS: 'no-reply@curryxu.com',
  AUTH_SIGNING_PRIVATE_KEY: PRIVATE_KEY,
  AUTH_CODE_HMAC_SECRET: HMAC_SECRET,
  AUTH_ORIGIN_SECRETS: ORIGIN_SECRET,
  AUTH_TOTP_KEY: TOTP_KEY,
  DB_HOST: 'db.internal',
  DB_NAME: 'curryxu',
  DB_USER: 'curryxu_app',
  DB_PASSWORD: randomBytes(16).toString('hex'),
}

const local: NodeJS.ProcessEnv = {
  APP_ENV: 'local',
  AUTH_SITE_ORIGIN: 'http://localhost:5174',
  AUTH_SECRETARY_ORIGIN: 'http://localhost:5173',
  AUTH_BLOG_ORIGIN: 'http://localhost:3001',
  EMAIL_PROVIDER: 'mock',
}

function failure(env: NodeJS.ProcessEnv): ConfigError {
  try {
    loadConfig(env)
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError)
    return error as ConfigError
  }
  throw new Error('应当抛 ConfigError')
}

describe('启动时校验密钥与配置', () => {
  it('生产环境配置齐全时通过，并取默认值', () => {
    expect(loadConfig(production)).toEqual({
      appEnv: 'production',
      port: 4000,
      siteOrigin: 'https://curryxu.com',
      secretaryOrigin: 'https://mysecretary.curryxu.com',
      blogOrigin: 'https://blog.curryxu.com',
      cookieDomain: 'curryxu.com',
      db: {
        host: 'db.internal',
        port: 5432,
        name: 'curryxu',
        user: 'curryxu_app',
        password: production.DB_PASSWORD,
        ssl: true,
      },
      emailProvider: 'ses',
      sesRegion: 'ap-southeast-1',
      sesFrom: 'no-reply@curryxu.com',
      emailDailyLimit: 200,
      signingPrivateKey: PRIVATE_KEY,
      extraPublicKeys: [],
      codeHmacSecret: HMAC_SECRET,
      originSecrets: [ORIGIN_SECRET],
      totpKey: TOTP_KEY,
    })
  })

  it.each([
    'AUTH_SIGNING_PRIVATE_KEY',
    'AUTH_CODE_HMAC_SECRET',
    'AUTH_ORIGIN_SECRETS',
    'SES_REGION',
    'SES_FROM_ADDRESS',
    'AUTH_SITE_ORIGIN',
    'AUTH_SECRETARY_ORIGIN',
    'AUTH_BLOG_ORIGIN',
    'AUTH_COOKIE_DOMAIN',
    'AUTH_TOTP_KEY',
  ])('缺私钥拒绝启动：生产环境缺 %s', (name) => {
    expect(failure({ ...production, [name]: undefined }).message).toContain(name)
    expect(failure({ ...production, [name]: '' }).message).toContain(name)
  })

  it.each(['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'])(
    '生产缺数据库配置拒绝启动：%s（服务与迁移命令）',
    (name) => {
      for (const value of [undefined, '']) {
        const env = { ...production, [name]: value }
        expect(failure(env).variables).toEqual([name])
        expect(() => loadDbConfig(env)).toThrow(name)
      }
    },
  )

  it('本机缺数据库配置时用默认值', () => {
    expect(loadConfig(local).db).toEqual({
      host: 'localhost',
      port: 5432,
      name: 'curryxu_auth',
      user: 'curryxu',
      password: '',
      ssl: false,
    })
  })

  it.each([
    ['AUTH_SITE_ORIGIN', 'http://curryxu.com'],
    ['AUTH_SECRETARY_ORIGIN', 'http://mysecretary.curryxu.com'],
    ['AUTH_BLOG_ORIGIN', 'http://blog.curryxu.com'],
    ['AUTH_BLOG_ORIGIN', 'https://blog.curryxu.com/'],
    ['AUTH_BLOG_ORIGIN', 'https://blog.curryxu.com/path'],
    ['AUTH_BLOG_ORIGIN', 'blog.curryxu.com'],
    ['AUTH_COOKIE_DOMAIN', 'example.com'],
    ['EMAIL_PROVIDER', 'mock'],
    ['EMAIL_PROVIDER', 'smtp'],
    ['AUTH_CODE_HMAC_SECRET', 'h'.repeat(31)],
    ['AUTH_EMAIL_DAILY_LIMIT', '0'],
    ['AUTH_EMAIL_DAILY_LIMIT', 'abc'],
    ['PORT', 'abc'],
    ['DB_PORT', '70000'],
  ])('线上地址或 Cookie 域不对：%s=%s', (name, value) => {
    expect(failure({ ...production, [name]: value }).message).toContain(name)
  })

  it('HMAC 密钥 32 字符、发信上限为正整数时通过', () => {
    const config = loadConfig({
      ...production,
      AUTH_CODE_HMAC_SECRET: 'h'.repeat(32),
      AUTH_EMAIL_DAILY_LIMIT: '50',
    })
    expect(config.emailDailyLimit).toBe(50)
  })

  it.each([undefined, '', 'prod'])('未指明运行环境时按生产处理（APP_ENV=%s）', (appEnv) => {
    expect(loadConfig({ ...production, APP_ENV: appEnv }).appEnv).toBe('production')
    expect(failure({ ...local, APP_ENV: appEnv }).message).toContain('AUTH_SIGNING_PRIVATE_KEY')
  })

  it('一次列出全部不合格的变量名，且不含任何值', () => {
    const { message } = failure({
      ...production,
      SES_REGION: undefined,
      AUTH_BLOG_ORIGIN: 'http://blog.curryxu.com',
      AUTH_CODE_HMAC_SECRET: HMAC_SECRET.slice(0, 31),
    })
    for (const name of ['SES_REGION', 'AUTH_BLOG_ORIGIN', 'AUTH_CODE_HMAC_SECRET']) {
      expect(message).toContain(name)
    }
    for (const value of [HMAC_SECRET.slice(0, 31), PRIVATE_KEY, ORIGIN_SECRET, 'http://']) {
      expect(message).not.toContain(value)
    }
  })

  it('回源密钥按逗号分隔，去掉首尾空白与空项', () => {
    const [a, b] = ['a'.repeat(32), 'b'.repeat(32)]
    const config = loadConfig({ ...production, AUTH_ORIGIN_SECRETS: ` ${a} , ,${b} ` })
    expect(config.originSecrets).toEqual([a, b])
  })

  it.each([
    ['production', production],
    ['local', local],
  ])('回源密钥过短：%s 环境有一个值不足 32 字符就拒绝启动，错误不含值', (_, env) => {
    const short = randomBytes(16).toString('hex').slice(0, 31)
    const { message, variables } = failure({
      ...env,
      AUTH_ORIGIN_SECRETS: `${ORIGIN_SECRET}, ${short} `,
    })
    expect(variables).toEqual(['AUTH_ORIGIN_SECRETS'])
    expect(message).not.toContain(short)
    expect(message).not.toContain(ORIGIN_SECRET)
  })

  it('生产环境回源密钥没有一个有效值时拒绝启动', () => {
    const { message } = failure({ ...production, AUTH_ORIGIN_SECRETS: '  ,' })
    expect(message).toContain('AUTH_ORIGIN_SECRETS')
    expect(message).not.toContain(',  ')
  })

  it('附加公钥按 PEM 块拆分', () => {
    const blocks = [keyPair.publicKey.trim(), rsaPems().publicKey.trim()]
    const config = loadConfig({
      ...production,
      AUTH_EXTRA_PUBLIC_KEYS: `${blocks[0]}\n${blocks[1]}\n`,
    })
    expect(config.extraPublicKeys).toEqual(blocks)
  })

  it('附加公钥里放了私钥时拒绝启动，错误不含内容', () => {
    const leaked = rsaPems().privateKey
    const { message, variables } = failure({
      ...production,
      AUTH_EXTRA_PUBLIC_KEYS: `${keyPair.publicKey}${leaked}`,
    })
    expect(variables).toEqual(['AUTH_EXTRA_PUBLIC_KEYS'])
    expect(message).not.toContain('PRIVATE')
    expect(message).not.toContain(leaked.split('\n')[1])
  })

  it('签名私钥格式不对时拒绝启动，错误不含内容', () => {
    const { message, variables } = failure({
      ...production,
      AUTH_SIGNING_PRIVATE_KEY: 'not-a-private-key',
    })
    expect(variables).toEqual(['AUTH_SIGNING_PRIVATE_KEY'])
    expect(message).not.toContain('not-a-private-key')
  })

  it('附加公钥含 PEM 块以外的内容时拒绝启动', () => {
    const { message } = failure({ ...production, AUTH_EXTRA_PUBLIC_KEYS: 'not-a-pem' })
    expect(message).toContain('AUTH_EXTRA_PUBLIC_KEYS')
    expect(message).not.toContain('not-a-pem')
  })

  it.each([
    ['短一位', 'a'.repeat(63)],
    ['长一位', 'a'.repeat(65)],
    ['不是十六进制', 'g'.repeat(64)],
  ])('缺密钥或密文被挪用：AUTH_TOTP_KEY %s时拒绝启动，错误不含值', (_, value) => {
    for (const env of [production, local]) {
      const { message, variables } = failure({ ...env, AUTH_TOTP_KEY: value })
      expect(variables).toEqual(['AUTH_TOTP_KEY'])
      expect(message).not.toContain(value)
    }
  })

  it('缺密钥或密文被挪用：本机缺 AUTH_TOTP_KEY 时随机生成', () => {
    const { totpKey } = loadConfig(local)
    expect(totpKey).toMatch(/^[0-9a-f]{64}$/)
    expect(loadConfig(local).totpKey).not.toBe(totpKey)
  })

  it('本地环境自动生成临时密钥：缺密钥与回源密钥可通过', () => {
    const config = loadConfig(local)
    expect(config.appEnv).toBe('local')
    expect(config.signingPrivateKey).toBeUndefined()
    expect(config.cookieDomain).toBeUndefined()
    expect(config.originSecrets).toEqual([])
    expect(config.db.ssl).toBe(false)
    expect(config.codeHmacSecret.length).toBeGreaterThanOrEqual(32)
    expect(loadConfig(local).codeHmacSecret).not.toBe(config.codeHmacSecret)
  })

  it('迁移命令只读数据库配置', () => {
    expect(
      loadDbConfig({
        DB_HOST: 'db',
        DB_PORT: '6000',
        DB_NAME: 'curryxu',
        DB_USER: 'curryxu_app',
        DB_PASSWORD: ' p ',
      }),
    ).toEqual({
      host: 'db',
      port: 6000,
      name: 'curryxu',
      user: 'curryxu_app',
      password: ' p ',
      ssl: true,
    })
    expect(() => loadDbConfig({ DB_PORT: 'abc' })).toThrow(ConfigError)
  })

  describe('进程级', () => {
    const root = resolve(__dirname, '../..')
    let outDir: string
    let result: SpawnSyncReturns<string>

    beforeAll(() => {
      // 放在 node_modules 下：编译产物按常规规则就能找到依赖，不依赖事先 pnpm build
      outDir = mkdtempSync(join(root, 'node_modules', '.test-build-'))
      execFileSync(
        process.execPath,
        [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.build.json', '--outDir', outDir],
        { cwd: root },
      )
      cpSync(join(root, 'src/legal/content'), join(outDir, 'legal/content'), { recursive: true })
      result = spawnSync(process.execPath, [join(outDir, 'main.js')], {
        env: { ...production, AUTH_SIGNING_PRIVATE_KEY: undefined, PORT: '0' },
        encoding: 'utf8',
        timeout: 20_000,
      })
    })
    afterAll(() => {
      if (outDir) rmSync(outDir, { recursive: true, force: true })
    })

    it('缺私钥拒绝启动', () => {
      expect(result.signal).toBeNull()
      expect(result.status).toBe(1)
      const output = result.stdout + result.stderr
      expect(output).toContain('AUTH_SIGNING_PRIVATE_KEY')
      expect(output).not.toContain(HMAC_SECRET)
      expect(output).not.toContain(ORIGIN_SECRET)
    })

    it('缺密钥或密文被挪用：生产缺 AUTH_TOTP_KEY 时进程非零退出并指出变量名', () => {
      const failed = spawnSync(process.execPath, [join(outDir, 'main.js')], {
        env: { ...production, AUTH_TOTP_KEY: undefined, PORT: '0' },
        encoding: 'utf8',
        timeout: 20_000,
      })
      expect(failed.status).toBe(1)
      const output = failed.stdout + failed.stderr
      expect(output).toContain('AUTH_TOTP_KEY')
      expect(output).not.toContain(HMAC_SECRET)
    }, 20_000)

    it('监听失败时记结构化日志并以 1 退出', async () => {
      const blocker = createServer()
      await new Promise<void>((done) => blocker.listen(0, done))
      const { host, port, user, password } = inject('postgres')
      try {
        const failed = spawnSync(process.execPath, [join(outDir, 'main.js')], {
          env: {
            ...local,
            PORT: String((blocker.address() as AddressInfo).port),
            DB_HOST: host,
            DB_PORT: String(port),
            DB_USER: user,
            DB_PASSWORD: password,
            DB_NAME: await createDatabase(),
          },
          encoding: 'utf8',
          timeout: 15_000,
        })
        expect(failed.signal).toBeNull()
        expect(failed.status).toBe(1)
        expect(failed.stderr).toContain('bootstrap_failed')
        for (const line of failed.stderr.split('\n').filter(Boolean)) {
          expect(() => JSON.parse(line) as unknown).not.toThrow()
        }
      } finally {
        blocker.close()
      }
    }, 20_000)

    function migrate(env: NodeJS.ProcessEnv): SpawnSyncReturns<string> {
      return spawnSync(process.execPath, [join(outDir, 'migrate.js')], {
        env,
        encoding: 'utf8',
        timeout: 20_000,
      })
    }

    it('迁移命令只凭数据库配置建表，可重复执行', async () => {
      const { host, port, user, password } = inject('postgres')
      const env = {
        APP_ENV: 'local',
        DB_HOST: host,
        DB_PORT: String(port),
        DB_USER: user,
        DB_PASSWORD: password,
        DB_NAME: await createDatabase({ migrate: false }),
      }
      const first = migrate(env)
      expect(first.status).toBe(0)
      expect(first.stdout).toContain('Init1766620800000')
      const second = migrate(env)
      expect(second.status).toBe(0)
      expect(second.stdout).not.toContain('Init1766620800000')
    }, 20_000)

    it('生产缺数据库配置拒绝启动：迁移命令日志只写变量名', () => {
      const password = randomBytes(16).toString('hex')
      const failed = migrate({ DB_PASSWORD: password })
      expect(failed.status).toBe(1)
      const output = failed.stdout + failed.stderr
      for (const name of ['DB_HOST', 'DB_NAME', 'DB_USER']) expect(output).toContain(name)
      expect(output).not.toContain('DB_PASSWORD')
      expect(output).not.toContain(password)
    }, 20_000)

    it('迁移失败时退出码为 1，日志不含密码', () => {
      const password = randomBytes(16).toString('hex')
      // 端口 1 没有服务监听
      const failed = migrate({ APP_ENV: 'local', DB_PORT: '1', DB_PASSWORD: password })
      expect(failed.status).toBe(1)
      const output = failed.stdout + failed.stderr
      expect(output).toContain('migrate_failed')
      expect(output).toMatch(/"errorType":"\w*Error"/)
      expect(output).toContain('"code":"ECONNREFUSED"')
      expect(output).not.toContain('connect ECONNREFUSED')
      expect(output).not.toContain(password)
    }, 20_000)
  })
})

describe('站长账号编号', () => {
  it.each([undefined, '', '   '])('没配（%j）时照常启动，没有站长', (value) => {
    expect(
      loadConfig({ ...production, AUTH_OWNER_ACCOUNT_ID: value }).ownerAccountId,
    ).toBeUndefined()
  })

  it('正整数去掉首尾空白后生效', () => {
    expect(loadConfig({ ...production, AUTH_OWNER_ACCOUNT_ID: ' 12\n' }).ownerAccountId).toBe('12')
  })

  it.each(['abc', '0', '-1', '012', '1.5', '1,2', '1 2', '１２', '12345678901234567890'])(
    '写错（%j）时拒绝启动，只报变量名',
    (value) => {
      const error = failure({ ...production, AUTH_OWNER_ACCOUNT_ID: value })
      expect(error.variables).toEqual(['AUTH_OWNER_ACCOUNT_ID'])
      expect(error.message).toBe('配置不合格：AUTH_OWNER_ACCOUNT_ID')
    },
  )
})
