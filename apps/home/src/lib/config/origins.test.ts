// @vitest-environment node
import { join } from 'node:path'
import { loadEnv } from 'vite'
import { describe, expect, it } from 'vitest'
import { readOrigins } from './origins'

describe('主页内容与入口：地址缺省值与覆盖', () => {
  it('主页内容与入口：没有变量时用三个线上地址', () => {
    expect(readOrigins({})).toEqual({
      home: 'https://curryxu.com',
      secretary: 'https://mysecretary.curryxu.com',
      blog: 'https://blog.curryxu.com',
    })
  })

  it('主页内容与入口：给了变量就用变量', () => {
    expect(
      readOrigins({
        VITE_HOME_ORIGIN: 'http://a.test',
        VITE_SECRETARY_ORIGIN: 'http://b.test',
        VITE_BLOG_ORIGIN: 'http://c.test',
      }),
    ).toEqual({ home: 'http://a.test', secretary: 'http://b.test', blog: 'http://c.test' })
  })

  it('主页内容与入口：本机开发用三个 localhost 地址', () => {
    const env = loadEnv('development', join(import.meta.dirname, '../../..'), 'VITE_')
    expect(readOrigins(env)).toEqual({
      home: 'http://localhost:5174',
      secretary: 'http://localhost:5173',
      blog: 'http://localhost:3001',
    })
  })
})
