import { describe, expect, it } from 'vitest'
import { clientTracker } from '../../src/http/client-ip'

const CONNECTION = '192.0.2.10'
const request = (forwarded?: string, ip: string | undefined = CONNECTION) => ({
  headers: forwarded === undefined ? {} : { 'x-forwarded-for': forwarded },
  ip,
})

describe('按 CloudFront 记录的地址识别访客', () => {
  it('不同访客分别计数：取从右往左数第二个地址', () => {
    expect(clientTracker(request('203.0.113.7, 130.176.0.1'), true)).toBe('203.0.113.7')
    expect(clientTracker(request('198.51.100.4,130.176.0.1'), true)).toBe('198.51.100.4')
  })

  it('在前面追加伪造地址无效', () => {
    expect(clientTracker(request('1.1.1.1, evil, 203.0.113.7, 130.176.0.1'), true)).toBe(
      '203.0.113.7',
    )
  })

  it.each([
    ['2001:db8:1:2::1', '2001:db8:1:2::/64'],
    ['2001:DB8:1:2:aaaa:bbbb:cccc:dddd', '2001:db8:1:2::/64'],
    ['::ffff:203.0.113.7', '203.0.113.7'],
  ])('不同访客分别计数：%s 按网段归为 %s', (ip, expected) => {
    expect(clientTracker(request(`${ip}, 130.176.0.1`), true)).toBe(expected)
  })

  it.each([
    ['头缺失', undefined],
    ['空串', ''],
    ['只有一项', '203.0.113.7'],
    ['倒数第二项为空', '203.0.113.7, , 130.176.0.1'],
    ['全是空项', ',,'],
    ['倒数第二项不是地址', 'unknown, 130.176.0.1'],
    ['倒数第二项带端口', '203.0.113.7:443, 130.176.0.1'],
  ])('不同访客分别计数：%s 时用连接地址', (_name, forwarded) => {
    expect(clientTracker(request(forwarded), true)).toBe(CONNECTION)
  })

  it('不同访客分别计数：连接地址同样归一化，取不到也不抛错', () => {
    expect(clientTracker(request(undefined, '::ffff:192.0.2.10'), true)).toBe(CONNECTION)
    expect(() => clientTracker({ headers: {}, ip: undefined }, true)).not.toThrow()
  })

  it('在前面追加伪造地址无效：未配回源密钥时忽略该头', () => {
    expect(clientTracker(request('203.0.113.7, 130.176.0.1'), false)).toBe(CONNECTION)
  })
})
