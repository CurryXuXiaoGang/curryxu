import { randomBytes } from 'node:crypto'
import type { Server } from 'node:http'
import type { Type } from '@nestjs/common'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Client } from 'pg'
import supertest from 'supertest'
import { DataSource } from 'typeorm'
import { inject } from 'vitest'
import type { SiteClient } from '../../src/admin/site-client'
import { createApp } from '../../src/app.setup'
import type { Clock } from '../../src/clock'
import type { AuthConfig } from '../../src/config'
import { dataSourceOptions } from '../../src/database'
import { rsaPems } from '../keys-fixture'
import { FakeEmailSender } from './fake-email-sender'
import { FakeEventSender } from './fake-event-sender'
import { FakeSiteClient } from './fake-site-client'

export class TestClock implements Clock {
  private time = Date.now()

  now(): Date {
    return new Date(this.time)
  }

  advance(ms: number): void {
    this.time += ms
  }
}

export interface TestAppOptions {
  /** 覆盖默认配置项 */
  config?: Partial<AuthConfig>
  /** 覆盖连库参数；用于模拟数据库不可达，此时不等连接建立 */
  db?: Partial<AuthConfig['db']>
  /** 只给测试挂的模块，比如专门抛错的控制器 */
  extraModules?: Type[]
  /** 沿用已有的库，用于模拟服务重启 */
  database?: string
  /** 事先设好结果的假事件发送器，用于观察启动时就发生的发送 */
  events?: FakeEventSender
  /** 后台向子站取数用的假客户端 */
  siteClient?: SiteClient
}

export interface TestApp {
  app: NestExpressApplication
  /** 默认像经过 CloudFront 的同站网页请求；个别用例用 set 覆盖、unset 去掉 */
  http: Pick<ReturnType<typeof supertest>, 'get' | 'post' | 'options'>
  clock: TestClock
  dataSource: DataSource
  database: string
  email: FakeEmailSender
  events: FakeEventSender
  close(): Promise<void>
}

export function databaseConfig(name: string): AuthConfig['db'] {
  const { host, port, user, password } = inject('postgres')
  return { host, port, user, password, name, ssl: false }
}

export async function createDatabase({ migrate = true } = {}): Promise<string> {
  const { database } = inject('postgres')
  const name = `auth_test_${randomBytes(8).toString('hex')}`
  const client = new Client(toClientConfig(databaseConfig(database)))
  await client.connect()
  try {
    await client.query(`CREATE DATABASE ${name}`)
  } finally {
    await client.end()
  }
  if (migrate) {
    const dataSource = new DataSource(dataSourceOptions(databaseConfig(name)))
    await dataSource.initialize()
    try {
      await dataSource.runMigrations()
    } finally {
      await dataSource.destroy()
    }
  }
  return name
}

function toClientConfig({ host, port, user, password, name }: AuthConfig['db']) {
  return { host, port, user, password, database: name }
}

function testConfig(name: string, db: Partial<AuthConfig['db']> = {}): AuthConfig {
  return {
    appEnv: 'local',
    port: 0,
    siteOrigin: 'http://localhost:5174',
    secretaryOrigin: 'http://localhost:5173',
    blogOrigin: 'http://localhost:3001',
    db: { ...databaseConfig(name), ...db },
    emailProvider: 'mock',
    emailDailyLimit: 200,
    signingPrivateKey: rsaPems().privateKey,
    extraPublicKeys: [],
    codeHmacSecret: randomBytes(32).toString('hex'),
    originSecrets: [randomBytes(32).toString('hex')],
    totpKey: randomBytes(32).toString('hex'),
  }
}

// 倒数第二项是访客地址。每个请求换一个，无关限流的并发用例才不会互相占额度
let visitors = 0

export function forwardedFor(visitor?: string): string {
  visitors += 1
  return `${visitor ?? `10.${(visitors >> 16) & 255}.${(visitors >> 8) & 255}.${visitors & 255}`}, 130.176.0.1`
}

function client(server: Server, config: AuthConfig): TestApp['http'] {
  const agent = supertest(server)
  const request = (method: keyof TestApp['http'], url: string) => {
    const req = agent[method](url)
      .set('Origin', config.siteOrigin)
      .set('X-Forwarded-For', forwardedFor())
    const [secret] = config.originSecrets
    return secret === undefined ? req : req.set('X-Origin-Verify', secret)
  }
  return {
    get: (url: string) => request('get', url),
    post: (url: string) => request('post', url),
    options: (url: string) => request('options', url),
  }
}

async function waitForDatabase(dataSource: DataSource): Promise<void> {
  const deadline = Date.now() + 30_000
  while (!dataSource.isInitialized) {
    if (Date.now() > deadline) throw new Error('测试数据库 30 秒内没有连上')
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

export async function startTestApp(opts: TestAppOptions = {}): Promise<TestApp> {
  const clock = new TestClock()
  const email = new FakeEmailSender()
  // 一律换假的：测试不能请求到本机可能在跑的真秘书服务
  const events = opts.events ?? new FakeEventSender()
  const database = opts.database ?? (await createDatabase())
  const config = { ...testConfig(database, opts.db), ...opts.config }
  const app = await createApp(config, {
    clock,
    emailSender: email,
    eventSender: events,
    siteClient: opts.siteClient ?? new FakeSiteClient(),
    extraModules: opts.extraModules,
  })
  // 真正监听端口：supertest 对没监听的 server 会按请求起停，并发请求会互相打断
  await app.listen(0, '127.0.0.1')
  const dataSource = app.get(DataSource)
  if (!opts.db) await waitForDatabase(dataSource)
  return {
    app,
    http: client(app.getHttpServer() as Server, config),
    clock,
    dataSource,
    database,
    email,
    events,
    close: () => app.close(),
  }
}
