import { Controller, Get, HttpException, Module } from '@nestjs/common'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../src/app.setup'
import { loadConfig } from '../../src/config'
import { EmailSender } from '../../src/email/email-sender'
import { MockEmailSender } from '../../src/email/mock-email-sender'
import { apiError } from '../../src/http/api-exception.filter'
import { captureOutput } from '../capture-output'
import { startTestApp, type TestApp } from './harness'

@Controller('api/test')
class ThrowingController {
  @Get('crash')
  crash(): never {
    throw new Error('secret-detail')
  }

  @Get('locked')
  locked(): never {
    throw apiError(429, 'auth.locked', { minutes: 15 }, 900)
  }

  @Get('conflict')
  conflict(): never {
    throw new HttpException('secret-detail', 409)
  }

  @Get('unavailable')
  unavailable(): never {
    throw new HttpException('secret-detail', 502)
  }
}

@Module({ controllers: [ThrowingController] })
class ThrowingModule {}

const localConfig = () =>
  loadConfig({
    APP_ENV: 'local',
    EMAIL_PROVIDER: 'mock',
    AUTH_SITE_ORIGIN: 'http://localhost:5174',
    AUTH_SECRETARY_ORIGIN: 'http://localhost:5173',
    AUTH_BLOG_ORIGIN: 'http://localhost:3001',
  })

let testApp: TestApp

beforeAll(async () => {
  testApp = await startTestApp({ extraModules: [ThrowingModule] })
})
afterAll(async () => {
  await testApp?.close()
})
afterEach(() => vi.restoreAllMocks())

describe('错误格式与语言', () => {
  it('无法解析的请求与内部错误：不存在的接口保留 404', async () => {
    const res = await testApp.http.get('/api/nope').expect(404)
    expect(res.body).toEqual({ statusCode: 404, message: '请求格式不正确' })
  })

  it('无法解析的请求与内部错误：请求体不是合法 JSON', async () => {
    const post = () =>
      testApp.http
        .post('/api/legal/version')
        .set('Content-Type', 'application/json')
        .send('{"email":')

    const zh = await post().expect(400)
    expect(zh.body).toEqual({ statusCode: 400, message: '请求格式不正确' })
    const en = await post().set('Accept-Language', 'en').expect(400)
    expect(en.body).toEqual({ statusCode: 400, message: 'Invalid request' })
  })

  it('无法解析的请求与内部错误：请求体过大保留 413', async () => {
    const res = await testApp.http
      .post('/api/legal/version')
      .send({ value: 'x'.repeat(200_000) })
      .expect(413)
    expect(res.body).toEqual({ statusCode: 413, message: '请求格式不正确' })
  })

  it('无法解析的请求与内部错误：内部错误不带细节', async () => {
    captureOutput()
    const zh = await testApp.http.get('/api/test/crash').expect(500)
    expect(zh.body).toEqual({ statusCode: 500, message: '服务暂时不可用，请稍后再试' })
    const en = await testApp.http.get('/api/test/crash').set('Accept-Language', 'en').expect(500)
    expect(en.body).toEqual({
      statusCode: 500,
      message: 'Something went wrong. Please try again later.',
    })
  })

  it('英文提示：apiError 原样输出并带 retryAfterSeconds', async () => {
    const res = await testApp.http.get('/api/test/locked').set('Accept-Language', 'en').expect(429)
    expect(res.body).toEqual({
      statusCode: 429,
      message:
        'Too many failed attempts. Your account is temporarily locked. Try again in 15 minutes.',
      retryAfterSeconds: 900,
    })
  })

  it('无法解析的请求与内部错误：框架异常的文字不外传', async () => {
    captureOutput()
    const conflict = await testApp.http.get('/api/test/conflict').expect(409)
    expect(conflict.body).toEqual({ statusCode: 409, message: '请求格式不正确' })
    const unavailable = await testApp.http.get('/api/test/unavailable').expect(500)
    expect(unavailable.body).toEqual({ statusCode: 500, message: '服务暂时不可用，请稍后再试' })
  })
})

// 其他集成测试都换上了假发信器，这里保证不替换时应用自己能按配置装配出来
describe('发送邮箱验证码', () => {
  let app: Awaited<ReturnType<typeof createApp>>

  beforeAll(async () => {
    app = await createApp(localConfig())
  })
  afterAll(async () => {
    await app?.close()
  })

  it('发送邮箱验证码：按配置构造发信器', () => {
    expect(app.get(EmailSender)).toBeInstanceOf(MockEmailSender)
  })
})

describe('响应不缓存', () => {
  it('错误响应与协议接口', async () => {
    captureOutput()
    for (const [path, status] of [
      ['/api/legal/version', 200],
      ['/api/nope', 404],
      ['/api/test/crash', 500],
    ] as const) {
      const res = await testApp.http.get(path).expect(status)
      expect(res.headers['cache-control'], path).toBe('no-store')
    }
    const invalid = await testApp.http
      .post('/api/legal/version')
      .set('Content-Type', 'application/json')
      .send('{')
      .expect(400)
    expect(invalid.headers['cache-control']).toBe('no-store')
  })
})

describe('日志不含敏感信息', () => {
  it('启动时初始化出错：只记错误类型，不记错误文字', async () => {
    class ClientInitError extends Error {}
    @Module({
      providers: [
        {
          provide: 'BROKEN_CLIENT',
          useFactory: () => {
            throw new ClientInitError('secret-detail user@example.com')
          },
        },
      ],
    })
    class BrokenModule {}
    const config = localConfig()
    const output = captureOutput()

    await expect(createApp(config, { extraModules: [BrokenModule] })).rejects.toThrow(
      ClientInitError,
    )

    expect(output.text()).toContain('ClientInitError')
    expect(output.text()).not.toContain('secret-detail')
    expect(output.text()).not.toContain('user@example.com')
  })

  it('内部错误', async () => {
    const output = captureOutput()
    await testApp.http.get('/api/test/crash').expect(500)

    await vi.waitFor(() => expect(output.text()).toContain('request_failed'))
    expect(output.text()).not.toContain('secret-detail')
  })
})
