import { generateKeyPairSync } from 'node:crypto'

// 测试密钥一律在进程内现生成，仓库里不放任何密钥
export function rsaPems(modulusLength = 2048) {
  return generateKeyPairSync('rsa', {
    modulusLength,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })
}
