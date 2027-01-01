// @vitest-environment node
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { createAuthApi, type AuthApi } from '.'

type Sent = { url: string; init: RequestInit }

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function setup(respond: () => Response | Promise<Response>, lang: 'zh' | 'en' = 'zh') {
  const sent: Sent[] = []
  const api = createAuthApi({
    lang,
    fetchImpl: async (url, init) => {
      sent.push({ url: String(url), init: init ?? {} })
      return respond()
    },
  })
  return { api, sent }
}

const LOGIN = { email: 'alice@example.com', password: 'abc12345' }
const SEND = { email: 'alice@example.com', purpose: 'register' } as const

describe('失败提示在操作处可见：接口客户端', () => {
  it('失败提示在操作处可见：超时', async () => {
    const api = createAuthApi({
      lang: 'zh',
      timeoutMs: 10,
      fetchImpl: (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        }),
    })
    expect(await api.login(LOGIN)).toEqual({ ok: false, status: null, message: null })
  })

  it('失败提示在操作处可见：连不上', async () => {
    const { api } = setup(() => Promise.reject(new TypeError('Failed to fetch')))
    expect(await api.login(LOGIN)).toEqual({ ok: false, status: null, message: null })
  })

  it('失败提示在操作处可见：限流保留提示与等待秒数', async () => {
    const body = { statusCode: 429, message: '请求太频繁，请稍后再试', retryAfterSeconds: 42 }
    const { api } = setup(() => json(429, body))
    expect(await api.login(LOGIN)).toEqual({
      ok: false,
      status: 429,
      message: '请求太频繁，请稍后再试',
      retryAfterSeconds: 42,
    })
  })

  it('失败提示在操作处可见：4xx 用接口的提示', async () => {
    const { api } = setup(() => json(401, { statusCode: 401, message: '邮箱或密码错误' }))
    expect(await api.login(LOGIN)).toEqual({ ok: false, status: 401, message: '邮箱或密码错误' })
  })

  it('失败提示在操作处可见：503 只有发验证码照传提示', async () => {
    const { api } = setup(() => json(503, { statusCode: 503, message: '邮件发送失败，请稍后重试' }))
    expect(await api.sendCode(SEND)).toEqual({
      ok: false,
      status: 503,
      message: '邮件发送失败，请稍后重试',
    })
    expect(await api.login(LOGIN)).toEqual({ ok: false, status: 503, message: null })
  })

  it('失败提示在操作处可见：500 不显示接口的内部提示', async () => {
    const { api } = setup(() => json(500, { statusCode: 500, message: 'Internal server error' }))
    expect(await api.login(LOGIN)).toEqual({ ok: false, status: 500, message: null })
    expect(await api.sendCode(SEND)).toEqual({ ok: false, status: 500, message: null })
  })

  it.each([403, 200])('失败提示在操作处可见：响应不是 JSON（%i）', async (status) => {
    const { api } = setup(
      () =>
        new Response('<html>gateway</html>', { status, headers: { 'content-type': 'text/html' } }),
    )
    const failure = { ok: false, status, message: null }
    expect(await api.login(LOGIN)).toEqual(failure)
    expect(await api.session()).toEqual(failure)
    expect(await api.refresh()).toEqual(failure)
    expect(
      await api.register({ ...LOGIN, code: '123456', nickname: '小艾', termsVersion: 'v' }),
    ).toEqual(failure)
    expect(await api.legalDocument('terms')).toEqual(failure)
  })

  it('失败提示在操作处可见：成功响应缺少约定字段时按失败处理', async () => {
    const { api } = setup(() => json(200, {}))
    for (const result of [
      await api.session(),
      await api.refresh(),
      await api.login(LOGIN),
      await api.sendCode(SEND),
      await api.legalVersion(),
      await api.legalDocument('privacy'),
    ]) {
      expect(result).toEqual({ ok: false, status: 200, message: null })
    }
  })
})

describe('页面语言跟随访客选择：接口请求', () => {
  it.each([
    ['zh', 'zh-CN'],
    ['en', 'en'],
  ] as const)('页面语言跟随访客选择：%s 界面的请求头', async (lang, header) => {
    const { api, sent } = setup(() => json(200, { status: 'active' }), lang)
    await api.login(LOGIN)
    const headers = new Headers(sent[0].init.headers)
    expect(headers.get('accept-language')).toBe(header)
    expect(headers.get('x-client')).toBeNull()
    expect(sent[0].init.credentials).toBe('same-origin')
  })
})

describe('凭据不外泄：请求与返回值', () => {
  it('凭据不外泄：密码与验证码只在请求体里', async () => {
    const { api, sent } = setup(() => json(200, { success: true, status: 'active' }))
    const register = { ...LOGIN, code: '123456', nickname: '小艾', termsVersion: '2026-12-25' }
    const reset = { email: LOGIN.email, code: '654321', newPassword: 'xyz98765' }
    await api.login(LOGIN)
    await api.register(register)
    await api.resetPassword(reset)
    expect(sent.map(({ url, init }) => [init.method, url, JSON.parse(String(init.body))])).toEqual([
      ['POST', '/api/auth/login', LOGIN],
      ['POST', '/api/auth/register', register],
      ['POST', '/api/auth/password/reset', reset],
    ])
    expect(new Headers(sent[0].init.headers).get('content-type')).toBe('application/json')
  })

  it('凭据不外泄：响应里多出的字段不会带给页面', async () => {
    const { api } = setup(() => json(200, { status: 'active', accessToken: 'secret' }))
    expect(await api.login(LOGIN)).toEqual({ ok: true, value: { status: 'active' } })
  })
})

describe('账号页与退出：各接口的地址与返回值', () => {
  const user = { id: '10001', email: 'alice@example.com', nickname: null }

  it.each([200, 201])('账号页与退出：%i 都算成功', async (status) => {
    const { api } = setup(() => json(status, { success: true }))
    expect(await api.refresh()).toEqual({ ok: true, value: true })
  })

  it.each([
    [{ status: 'anonymous' }, { status: 'anonymous' }],
    [
      { status: 'active', user },
      { status: 'active', user, totpEnabled: undefined, mfa: false },
    ],
    [
      { status: 'terms_required', user: { id: '10001', email: 'alice@example.com' } },
      { status: 'terms_required', user, totpEnabled: undefined, mfa: false },
    ],
  ])('账号页与退出：登录状态 %o', async (body, value) => {
    const { api, sent } = setup(() => json(200, body))
    expect(await api.session()).toEqual({ ok: true, value })
    expect(sent[0].url).toBe('/api/auth/session')
    expect(sent[0].init.method).toBe('GET')
  })

  it('账号页与退出：已登录却没有用户资料时按失败处理', async () => {
    const { api } = setup(() => json(200, { status: 'active' }))
    expect(await api.session()).toEqual({ ok: false, status: 200, message: null })
  })

  it('账号页与退出：写操作的地址与请求体', async () => {
    const { api, sent } = setup(() => json(200, { success: true }))
    await api.refresh()
    await api.logout()
    await api.deleteAccount()
    await api.agreeTerms('2026-12-25')
    expect(sent.map(({ url, init }) => [init.method, url, init.body])).toEqual([
      ['POST', '/api/auth/refresh', undefined],
      ['POST', '/api/auth/logout', undefined],
      ['POST', '/api/auth/account/delete', undefined],
      ['POST', '/api/auth/terms/agree', '{"version":"2026-12-25"}'],
    ])
  })

  it('发送邮箱验证码：返回冷却秒数', async () => {
    const { api, sent } = setup(() => json(200, { resendAfterSeconds: 60 }))
    expect(await api.sendCode(SEND)).toEqual({ ok: true, value: { resendAfterSeconds: 60 } })
    expect(sent[0].url).toBe('/api/auth/email/send-code')
    expect(JSON.parse(String(sent[0].init.body))).toEqual(SEND)
  })

  it('协议页面安全展示：版本与正文', async () => {
    const versions = { termsVersion: '2026-12-25', privacyVersion: '2026-12-25' }
    const version = setup(() => json(200, versions))
    expect(await version.api.legalVersion()).toEqual({ ok: true, value: versions })
    expect(version.sent[0].url).toBe('/api/legal/version')

    const doc = { version: '2026-12-25', html: '<p>x</p>', language: 'zh' }
    const legal = setup(() => json(200, doc))
    expect(await legal.api.legalDocument('privacy')).toEqual({ ok: true, value: doc })
    expect(legal.sent[0].url).toBe('/api/legal/privacy')
  })
})

describe('切换不等待也不报错：接口客户端', () => {
  it('切换不等待也不报错：保存账号语言，换页面也发得出去', async () => {
    const { api, sent } = setup(() => json(200, { language: 'en' }))
    expect(await api.setLanguage('en')).toEqual({ ok: true, value: true })
    expect(sent[0].url).toBe('/api/auth/language')
    expect(sent[0].init.method).toBe('POST')
    expect(sent[0].init.body).toBe('{"language":"en"}')
    expect(sent[0].init.keepalive).toBe(true)
  })
})

const bodyOf = (sent: Sent) => (sent.init.body ? JSON.parse(String(sent.init.body)) : null)
const CODES = ['aaaaa-aaaaa', 'bbbbb-bbbbb']

describe('登录时输入验证码：接口客户端', () => {
  it('两步登录：带 code 时放进请求体，不带时没有这个字段', async () => {
    const { api, sent } = setup(() => json(200, { status: 'active' }))
    await api.login(LOGIN)
    await api.login({ ...LOGIN, code: '246810' })
    expect(sent.map(bodyOf)).toEqual([LOGIN, { ...LOGIN, code: '246810' }])
  })

  it('两步登录：失败结果带 mfaRequired', async () => {
    const body = { statusCode: 401, message: '请输入两步验证码', mfaRequired: true }
    const { api } = setup(() => json(401, body))
    expect(await api.login(LOGIN)).toEqual({
      ok: false,
      status: 401,
      message: '请输入两步验证码',
      mfaRequired: true,
    })
  })

  it('按要求重新做两步验证：session 带 totpEnabled 和 mfa，mfa 缺省 false', async () => {
    const user = { id: '10001', email: 'alice@example.com', nickname: null }
    const full = setup(() => json(200, { status: 'active', user, totpEnabled: true, mfa: true }))
    expect(await full.api.session()).toEqual({
      ok: true,
      value: { status: 'active', user, totpEnabled: true, mfa: true },
    })
  })

  it.each([
    [{}, undefined],
    [{ totpEnabled: 'true' }, undefined],
    [{ totpEnabled: false }, false],
    [{ totpEnabled: true }, true],
  ])('账号页缺少数据时的显示：%o 解析出的 totpEnabled 是 %s', async (extra, expected) => {
    const user = { id: '10001', email: 'alice@example.com', nickname: null }
    const { api } = setup(() => json(200, { status: 'active', user, ...extra }))
    const result = await api.session()
    if (!result.ok || result.value.status === 'anonymous') throw new Error('应该已登录')
    expect(result.value.totpEnabled).toBe(expected)
    expect(result.value.mfa).toBe(false)
  })
})

describe('会话查询标出站点所有者：解析', () => {
  const user = { id: '10001', email: 'alice@example.com', nickname: null }

  it.each([
    [{ owner: true }, true],
    [{}, undefined],
    [{ owner: false }, undefined],
    [{ owner: 'true' }, undefined],
  ])('%o 解析出的 owner 是 %s', async (extra, expected) => {
    const { api } = setup(() => json(200, { status: 'active', user, ...extra }))
    const result = await api.session()
    if (!result.ok || result.value.status === 'anonymous') throw new Error('应该已登录')
    expect(result.value.owner).toBe(expected)
    expect('owner' in result.value).toBe(expected !== undefined)
  })
})

describe('账号页缺少数据时的显示：账号资料解析', () => {
  const base = { id: '10001', email: 'alice@example.com', nickname: null }
  async function userFrom(extra: object) {
    const { api } = setup(() => json(200, { status: 'active', user: { ...base, ...extra } }))
    const result = await api.session()
    if (!result.ok || result.value.status === 'anonymous') throw new Error('应该已登录')
    return result.value.user
  }
  const FIELDS = [
    'createdAt',
    'passwordUpdatedAt',
    'termsVersion',
    'termsAgreedAt',
    'nicknameRev',
  ] as const

  it('账号页缺少数据时的显示：没返回的字段是 undefined，不补 null 或 0', async () => {
    const user = await userFrom({})
    for (const field of FIELDS) expect(user[field]).toBeUndefined()
  })

  it('账号页缺少数据时的显示：返回的字段原样带上，null 与 0 保留', async () => {
    const full = {
      createdAt: '2026-12-25T17:00:00.000Z',
      passwordUpdatedAt: '2026-12-26T00:00:00.000Z',
      termsVersion: '2026-12-27',
      termsAgreedAt: '2026-12-27T00:00:00.000Z',
      nicknameRev: 3,
    }
    expect(await userFrom(full)).toEqual({ ...base, ...full })
    const empty = {
      passwordUpdatedAt: null,
      termsVersion: null,
      termsAgreedAt: null,
      nicknameRev: 0,
    }
    expect(await userFrom(empty)).toEqual({ ...base, ...empty })
  })

  it('账号页缺少数据时的显示：类型不对的字段按缺失处理', async () => {
    const user = await userFrom({
      createdAt: 'yesterday',
      passwordUpdatedAt: 5,
      termsVersion: 1,
      termsAgreedAt: '',
      nicknameRev: '1',
    })
    for (const field of FIELDS) expect(user[field]).toBeUndefined()
  })

  it('打开页面时账号语言的取得：只认 zh 和 en，其他值不带这一项', async () => {
    expect((await userFrom({ language: 'zh' })).language).toBe('zh')
    expect((await userFrom({ language: 'en' })).language).toBe('en')
    for (const language of [undefined, null, 'fr', 1]) {
      expect(await userFrom({ language })).not.toHaveProperty('language')
    }
  })
})

describe('账号页开启两步验证：接口客户端', () => {
  it.each([
    [
      'totpStatus',
      (api: AuthApi) => api.totpStatus(),
      'GET',
      '/api/auth/totp',
      null,
      { enabled: true, recoveryCodesLeft: 2 },
    ],
    [
      'totpSetup',
      (api: AuthApi) => api.totpSetup('abc12345'),
      'POST',
      '/api/auth/totp/setup',
      { password: 'abc12345' },
      { secret: 'AAAA', otpauthUri: 'otpauth://totp/x?secret=AAAA' },
    ],
    [
      'totpEnable',
      (api: AuthApi) => api.totpEnable('246810'),
      'POST',
      '/api/auth/totp/enable',
      { code: '246810' },
      { recoveryCodes: CODES },
    ],
    [
      'totpRegenerate',
      (api: AuthApi) => api.totpRegenerate('abc12345', '246810'),
      'POST',
      '/api/auth/totp/recovery-codes',
      { password: 'abc12345', code: '246810' },
      { recoveryCodes: CODES },
    ],
  ])('%s：请求与返回形状照约定', async (_, run, method, url, input, output) => {
    const { api, sent } = setup(() => json(200, output))
    expect(await run(api)).toEqual({ ok: true, value: output })
    expect([sent[0].init.method, sent[0].url, bodyOf(sent[0])]).toEqual([method, url, input])
  })

  it('totpDisable：请求与返回形状照约定', async () => {
    const { api, sent } = setup(() => json(200, { success: true }))
    expect(await api.totpDisable('abc12345', '246810')).toEqual({ ok: true, value: true })
    expect([sent[0].url, bodyOf(sent[0])]).toEqual([
      '/api/auth/totp/disable',
      { password: 'abc12345', code: '246810' },
    ])
  })

  it('形状不对的 2xx 按失败处理', async () => {
    const { api } = setup(() => json(200, { enabled: 'yes', recoveryCodes: [1] }))
    const failure = { ok: false, status: 200, message: null }
    expect(await api.totpStatus()).toEqual(failure)
    expect(await api.totpSetup('abc12345')).toEqual(failure)
    expect(await api.totpEnable('246810')).toEqual(failure)
    expect(await api.totpRegenerate('abc12345', '246810')).toEqual(failure)
  })
})

describe('账号页修改昵称：接口客户端', () => {
  it('账号页修改昵称 / 保存成功：POST auth/nickname，返回昵称和次数', async () => {
    const { api, sent } = setup(() => json(200, { nickname: '阿明', nicknameRev: 1 }))
    expect(await api.setNickname('阿明')).toEqual({
      ok: true,
      value: { nickname: '阿明', nicknameRev: 1 },
    })
    expect([sent[0].init.method, sent[0].url, sent[0].init.body]).toEqual([
      'POST',
      '/api/auth/nickname',
      JSON.stringify({ nickname: '阿明' }),
    ])
  })

  it.each([{}, { nickname: null, nicknameRev: 1 }, { nickname: '阿明', nicknameRev: '1' }])(
    '账号页修改昵称 / 保存失败：响应形状不对 %o',
    async (body) => {
      const { api } = setup(() => json(200, body))
      expect(await api.setNickname('阿明')).toEqual({ ok: false, status: 200, message: null })
    },
  )
})

/** 假 fetch 只记请求，答复由用例决定；不理会 signal，续期有没有被中止看记下的 signal */
function manual() {
  const sent: (Sent & { reply: (status: number) => Promise<void>; fail: () => Promise<void> })[] =
    []
  const settle = () => new Promise<void>((done) => setTimeout(done, 0))
  const fetchImpl: typeof fetch = (url, init) =>
    new Promise((resolve, reject) => {
      sent.push({
        url: String(url),
        init: init ?? {},
        reply: (status) => {
          resolve(json(status, { success: true, nickname: '阿明', nicknameRev: 1 }))
          return settle()
        },
        fail: () => {
          reject(new TypeError('Failed to fetch'))
          return settle()
        },
      })
    })
  // 页面上同时有好几个实例：续期和退出常常不是同一个发的
  const api = () => createAuthApi({ lang: 'zh', fetchImpl })
  const urls = () => sent.map(({ url }) => url.replace('/api/auth/', ''))
  const aborted = (index: number) => sent[index]!.init.signal!.aborted
  return { api, sent, urls, aborted }
}

const SAVES = [
  ['语言', 'language', (api: AuthApi) => api.setLanguage('en')],
  ['昵称', 'nickname', (api: AuthApi) => api.setNickname('阿明')],
] as const
const LEAVES = [
  ['退出', 'logout', (api: AuthApi) => api.logout()],
  ['注销', 'account/delete', (api: AuthApi) => api.deleteAccount()],
] as const

describe('保存语言后换新访问令牌：接口客户端', () => {
  it.each(SAVES)('保存语言后换新访问令牌：保存成功后续期（%s）', async (_, op, save) => {
    const { api, sent, urls } = manual()
    void save(api())
    expect(urls()).toEqual([op])
    await sent[0]!.reply(200)
    expect(urls()).toEqual([op, 'refresh'])
    expect(sent[1]!.init.method).toBe('POST')
    expect(sent[1]!.init.signal!.aborted).toBe(false)
  })

  it.each([500, 401, 403, null])('保存语言后换新访问令牌：不续期的情况（%s）', async (status) => {
    for (const [, op, save] of SAVES) {
      const { api, sent, urls } = manual()
      void save(api())
      await (status === null ? sent[0]!.fail() : sent[0]!.reply(status))
      expect(urls()).toEqual([op])
    }
  })

  it('保存语言后换新访问令牌：连点两次', async () => {
    const { api, sent, urls, aborted } = manual()
    void api().setLanguage('en')
    await sent[0]!.reply(200)
    void api().setLanguage('zh')
    await sent[2]!.reply(200)
    expect(urls()).toEqual(['language', 'refresh', 'language', 'refresh'])
    expect([aborted(1), aborted(3)]).toEqual([true, false])
  })

  it('保存语言后换新访问令牌：两次保存乱序答复，最后发的续期留下', async () => {
    const { api, sent, urls, aborted } = manual()
    void api().setLanguage('en')
    void api().setLanguage('zh')
    await sent[1]!.reply(200)
    await sent[0]!.reply(200)
    expect(urls()).toEqual(['language', 'language', 'refresh', 'refresh'])
    expect([aborted(2), aborted(3)]).toEqual([true, false])
  })

  it('保存语言后换新访问令牌：续期仍带 15 秒超时', async () => {
    vi.useFakeTimers()
    onTestFinished(() => void vi.useRealTimers())
    const { api, sent, aborted } = manual()
    void api().setLanguage('en')
    void sent[0]!.reply(200)
    await vi.advanceTimersByTimeAsync(14_999)
    expect(aborted(1)).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(aborted(1)).toBe(true)
  })
})

describe('晚到的续期不盖过退出：接口客户端', () => {
  it.each(LEAVES)('晚到的续期不盖过退出：续期还在路上时%s', async (_, op, leave) => {
    const { api, sent, urls, aborted } = manual()
    void api().setLanguage('en')
    await sent[0]!.reply(200)
    void leave(api())
    // 不等任何答复就发出
    expect(urls()).toEqual(['language', 'refresh', op])
    expect(aborted(1)).toBe(true)
  })

  it.each(LEAVES)('晚到的续期不盖过退出：保存成功晚于%s开始', async (_, op, leave) => {
    for (const status of [200, 500]) {
      const { api, sent, urls } = manual()
      void api().setLanguage('en')
      void api().setNickname('阿明')
      void leave(api())
      await sent[0]!.reply(200)
      await sent[2]!.reply(status)
      await sent[1]!.reply(200)
      expect(urls()).toEqual(['language', 'nickname', op])
    }
  })

  it.each(LEAVES)(
    '晚到的续期不盖过退出：%s途中才保存的，它失败后才答复也不续期',
    async (_, op, leave) => {
      const { api, sent, urls } = manual()
      void leave(api())
      void api().setLanguage('en')
      await sent[0]!.reply(500)
      await sent[1]!.reply(200)
      expect(urls()).toEqual([op, 'language'])
    },
  )

  it('晚到的续期不盖过退出：退出途中保存成功不续期', async () => {
    const { api, sent, urls } = manual()
    void api().logout()
    void api().setLanguage('en')
    await sent[1]!.reply(200)
    expect(urls()).toEqual(['logout', 'language'])
  })

  it('晚到的续期不盖过退出：等着结果的续期不被中止', async () => {
    const { api, urls, aborted } = manual()
    void api().refresh()
    void api().logout()
    void api().setLanguage('en')
    expect(urls()).toEqual(['refresh', 'logout', 'language'])
    expect(aborted(0)).toBe(false)
  })

  it.each([200, 500, null])('退出答复 %s 之后再点语言，照常续期', async (status) => {
    const { api, sent, urls, aborted } = manual()
    void api().logout()
    await (status === null ? sent[0]!.fail() : sent[0]!.reply(status))
    void api().setLanguage('en')
    await sent[1]!.reply(200)
    expect(urls()).toEqual(['logout', 'language', 'refresh'])
    expect(aborted(2)).toBe(false)
  })
})
