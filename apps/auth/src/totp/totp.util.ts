import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const PERIOD_SECONDS = 30
const DIGITS = 6
const WINDOW = 1
const CODE = /^\d{6}$/
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const ISSUER = 'curryxu.com'

// RFC 4226 建议的长度，与 SHA-1 输出等长
export function generateSecret(): Buffer {
  return randomBytes(20)
}

// RFC 4648，不带填充：验证器应用不认 `=`
export function base32Encode(data: Buffer): string {
  let out = ''
  let buffer = 0
  let bits = 0
  for (const byte of data) {
    buffer = ((buffer << 8) | byte) & 0xfff
    bits += 8
    while (bits >= 5) {
      bits -= 5
      out += BASE32.charAt((buffer >> bits) & 31)
    }
  }
  if (bits > 0) out += BASE32.charAt((buffer << (5 - bits)) & 31)
  return out
}

export function stepOf(now: Date): number {
  return Math.floor(now.getTime() / 1000 / PERIOD_SECONDS)
}

export function totpAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const mac = createHmac('sha1', secret).update(counter).digest()
  const offset = mac.readUInt8(mac.length - 1) & 0x0f
  const binary = mac.readUInt32BE(offset) & 0x7fffffff
  return String(binary % 10 ** DIGITS).padStart(DIGITS, '0')
}

// 从最晚的时段比起：万一两个时段同码，记下较晚的那个，同一个码才不会被再用一次
export function matchStep(secret: Buffer, code: string, now: Date): number | null {
  if (!CODE.test(code)) return null
  const given = Buffer.from(code)
  const current = stepOf(now)
  for (let step = current + WINDOW; step >= current - WINDOW; step -= 1) {
    if (timingSafeEqual(given, Buffer.from(totpAt(secret, step)))) return step
  }
  return null
}

export function otpauthUri(secretBase32: string, email: string): string {
  return (
    `otpauth://totp/${ISSUER}:${encodeURIComponent(email)}` +
    `?secret=${secretBase32}&issuer=${ISSUER}&algorithm=SHA1&digits=${DIGITS}&period=${PERIOD_SECONDS}`
  )
}
