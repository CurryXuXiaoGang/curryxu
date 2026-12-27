import { createHash, randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { hashRecoveryCode, newRecoveryCodes } from '../../src/totp/recovery-codes'
import { openSecret, sealSecret } from '../../src/totp/secret-box'
import {
  base32Encode,
  generateSecret,
  matchStep,
  otpauthUri,
  stepOf,
  totpAt,
} from '../../src/totp/totp.util'

// RFC 6238 附录 B 的 SHA-1 密钥；附录给 8 位，这里取后 6 位
const RFC_SECRET = Buffer.from('12345678901234567890')
const at = (seconds: number) => new Date(seconds * 1000)

describe('同一个验证码只能用一次', () => {
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1234567890, '005924'],
    [2000000000, '279037'],
  ])('并发提交与时间偏差：RFC 6238 向量 %i 秒', (seconds, code) => {
    expect(totpAt(RFC_SECRET, stepOf(at(seconds)))).toBe(code)
    expect(matchStep(RFC_SECRET, code, at(seconds))).toBe(Math.floor(seconds / 30))
  })

  it('并发提交与时间偏差：前后各 1 个时段有效，返回验证码所属时段', () => {
    const now = at(1234567890)
    const step = stepOf(now)
    for (const offset of [-1, 0, 1]) {
      expect(matchStep(RFC_SECRET, totpAt(RFC_SECRET, step + offset), now)).toBe(step + offset)
    }
  })

  it('并发提交与时间偏差：偏 2 个时段或更多不接受', () => {
    const now = at(1234567890)
    const step = stepOf(now)
    for (const offset of [-3, -2, 2]) {
      expect(matchStep(RFC_SECRET, totpAt(RFC_SECRET, step + offset), now)).toBeNull()
    }
  })

  it.each(['', '28708', '2870820', '28708a', ' 287082'])(
    '并发提交与时间偏差：不是 6 位数字的输入「%s」不匹配',
    (code) => {
      expect(matchStep(RFC_SECRET, code, at(59))).toBeNull()
    },
  )
})

describe('验证器密钥加密存放', () => {
  const key = randomBytes(32)
  const secret = generateSecret()

  it('库里看不到明文：密文能解回原密钥，但不含它的任何常见写法', () => {
    const sealed = sealSecret(key, '10001', secret)
    expect(openSecret(key, '10001', sealed)).toEqual(secret)
    expect(sealed).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/)
    expect(sealed.length).toBeLessThanOrEqual(255)
    for (const encoding of ['base64url', 'base64', 'hex'] as const) {
      expect(sealed).not.toContain(secret.toString(encoding))
    }
    expect(sealed).not.toContain(base32Encode(secret))
    expect(sealSecret(key, '10001', secret)).not.toBe(sealed)
  })

  it('缺密钥或密文被挪用：换一个账号编号或加密密钥解不开', () => {
    const sealed = sealSecret(key, '10001', secret)
    expect(openSecret(key, '10002', sealed)).toBeNull()
    expect(openSecret(randomBytes(32), '10001', sealed)).toBeNull()
  })

  it('缺密钥或密文被挪用：被改过、截短或格式不对的密文解不开', () => {
    const [iv, tag, data] = sealSecret(key, '10001', secret).split('.') as [string, string, string]
    const flipped = Buffer.from(data, 'base64url')
    flipped[0] = (flipped[0] ?? 0) ^ 1
    const shortTag = Buffer.from(tag, 'base64url').subarray(0, 4).toString('base64url')
    for (const sealed of [
      `${iv}.${tag}.${flipped.toString('base64url')}`,
      `${iv}.${shortTag}.${data}`,
      `${iv}.${tag}`,
      `${iv}.${tag}.${data}.x`,
      '',
    ]) {
      expect(openSecret(key, '10001', sealed)).toBeNull()
    }
  })

  it('库里看不到明文：新密钥 20 字节且每次不同', () => {
    expect(secret).toHaveLength(20)
    expect(generateSecret()).not.toEqual(secret)
  })

  // RFC 4648 §10 向量，去掉填充
  it.each([
    ['', ''],
    ['f', 'MY'],
    ['fo', 'MZXQ'],
    ['foo', 'MZXW6'],
    ['foob', 'MZXW6YQ'],
    ['fooba', 'MZXW6YTB'],
    ['foobar', 'MZXW6YTBOI'],
  ])('库里看不到明文：交给验证器的密钥用 base32 表示「%s」', (input, encoded) => {
    expect(base32Encode(Buffer.from(input))).toBe(encoded)
  })

  it('库里看不到明文：otpauth 链接带标签和固定参数', () => {
    expect(otpauthUri('MZXW6YTBOI', 'a+b@example.com')).toBe(
      'otpauth://totp/curryxu.com:a%2Bb%40example.com' +
        '?secret=MZXW6YTBOI&issuer=curryxu.com&algorithm=SHA1&digits=6&period=30',
    )
  })
})

describe('恢复码', () => {
  it('换一组：10 个互不相同的 xxxxx-xxxxx', () => {
    const codes = newRecoveryCodes()
    expect(codes).toHaveLength(10)
    expect(new Set(codes).size).toBe(10)
    for (const code of codes) expect(code).toMatch(/^[a-z2-7]{5}-[a-z2-7]{5}$/)
    expect(newRecoveryCodes()).not.toEqual(codes)
  })

  it('恢复码登录一次：大小写、连字符和空白不影响匹配，只存 SHA-256 摘要', () => {
    const digest = createHash('sha256').update('abcdefghij').digest('hex')
    for (const input of ['abcdefghij', 'abcde-fghij', 'ABCDE-FGHIJ', ' abcde fghij\n']) {
      expect(hashRecoveryCode(input)).toBe(digest)
    }
    expect(hashRecoveryCode('abcde-fghik')).not.toBe(digest)
  })
})
