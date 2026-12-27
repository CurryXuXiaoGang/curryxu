import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_BYTES = 12
// 不指定的话，解密会接受被截短的认证标签
const OPTIONS = { authTagLength: 16 }

// 账号编号作附加数据：密文挪到别的账号下就解不开
export function sealSecret(key: Buffer, userId: string, secret: Buffer): string {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv(ALGORITHM, key, iv, OPTIONS).setAAD(Buffer.from(userId))
  const data = Buffer.concat([cipher.update(secret), cipher.final()])
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url')).join('.')
}

export function openSecret(key: Buffer, userId: string, sealed: string): Buffer | null {
  const [iv, tag, data, ...rest] = sealed.split('.').map((part) => Buffer.from(part, 'base64url'))
  if (!iv || !tag || !data || rest.length) return null
  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv, OPTIONS)
      .setAAD(Buffer.from(userId))
      .setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()])
  } catch {
    return null
  }
}
