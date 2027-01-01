import { createHash, randomBytes } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminRepository } from '../../src/admin/admin.repository'
import { startTestApp, type TestApp } from './harness'

let testApp: TestApp
let repository: AdminRepository

beforeAll(async () => {
  testApp = await startTestApp()
  repository = testApp.app.get(AdminRepository)
})
afterAll(async () => {
  await testApp?.close()
})
beforeEach(async () => {
  await testApp.dataSource.query('TRUNCATE users CASCADE')
})
afterEach(() => vi.restoreAllMocks())

async function insertUser(id: number, createdAt: string, status = 1): Promise<string> {
  await testApp.dataSource.query(
    `INSERT INTO users (id, email, password_hash, status, created_at)
     VALUES ($1, $2, 'x', $3, $4)`,
    [id, `u${id}@example.com`, status, createdAt],
  )
  return String(id)
}

async function insertSession(userId: string, updatedAt: string, expiresAt = '2099-01-01') {
  await testApp.dataSource.query(
    `INSERT INTO auth_sessions (user_id, token_hash, expires_at, updated_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, createHash('sha256').update(randomBytes(16)).digest('hex'), expiresAt, updatedAt],
  )
}

// 注册时间一天一个，编号越大越新
async function insertMany(count: number): Promise<void> {
  await testApp.dataSource.query(
    `INSERT INTO users (id, email, password_hash, created_at)
     SELECT n, 'u' || n || '@example.com', 'x', timestamptz '2026-01-01Z' + n * interval '1 day'
       FROM generate_series(1, $1::int) AS n`,
    [count],
  )
}

describe('注册人数', () => {
  it('总数含封禁；新增只算落在范围里的，起点算、终点不算', async () => {
    const start = new Date('2026-12-24T16:00:00Z')
    const end = new Date('2026-12-31T16:00:00Z')
    await insertUser(1, '2026-12-24T15:59:59.999Z', 3)
    await insertUser(2, '2026-12-24T16:00:00Z')
    await insertUser(3, '2026-12-31T15:59:59.999Z')
    await insertUser(4, '2026-12-31T16:00:00Z')
    await insertUser(5, '2026-01-01T00:00:00Z')

    expect(await repository.counts(start, end)).toStrictEqual({ total: 5, new: 2 })
  })

  it('没有账号', async () => {
    const now = new Date()
    expect(await repository.counts(now, now)).toStrictEqual({ total: 0, new: 0 })
  })
})

describe('名单', () => {
  it('每页 50 人，新的在前；第二页是剩下最早的', async () => {
    await insertMany(51)

    const first = await repository.page(1)
    expect(first.total).toBe(51)
    expect(first.items.map((row) => row.id)).toEqual(
      Array.from({ length: 50 }, (_, i) => String(51 - i)),
    )
    const second = await repository.page(2)
    expect(second.total).toBe(51)
    expect(second.items).toStrictEqual([
      {
        id: '1',
        nickname: null,
        email: 'u1@example.com',
        createdAt: new Date('2026-01-02T00:00:00Z'),
      },
    ])
  })

  it('超出范围的页是空的，总数照给', async () => {
    await insertMany(3)
    expect(await repository.page(9)).toStrictEqual({ items: [], total: 3 })
  })

  it('同一注册时间按编号倒序；封禁的在名单里，注销的不在', async () => {
    await insertUser(7, '2026-06-01Z')
    await insertUser(9, '2026-06-01Z', 3)
    await insertUser(8, '2026-06-01Z')
    expect((await repository.page(1)).items.map((row) => row.id)).toEqual(['9', '8', '7'])

    // 注销就是整行删除
    await testApp.dataSource.query('DELETE FROM users WHERE id = 8')
    expect(await repository.page(1)).toMatchObject({ total: 2 })
    expect(await repository.account('8')).toBeNull()
  })

  it('按编号取一个账号', async () => {
    await insertUser(7, '2026-06-01Z')
    expect(await repository.account('7')).toStrictEqual({
      id: '7',
      nickname: null,
      email: 'u7@example.com',
      createdAt: new Date('2026-06-01Z'),
    })
    expect(await repository.account('999')).toBeNull()
  })

  it('倒着扫注册时间索引', async () => {
    await insertMany(3)
    const spy = vi.spyOn(testApp.dataSource, 'query')
    await repository.page(1)
    const [sql, parameters] = spy.mock.calls.find(([text]) => text.includes('ORDER BY'))!
    spy.mockRestore()

    const runner = testApp.dataSource.createQueryRunner()
    try {
      await runner.startTransaction()
      await runner.query('SET LOCAL enable_seqscan = off')
      const plan = (await runner.query(`EXPLAIN ${sql}`, parameters)) as object[]
      expect(JSON.stringify(plan)).toContain('Index Scan Backward using idx_users_created_at')
    } finally {
      await runner.rollbackTransaction()
      await runner.release()
    }
  })
})

describe('最近登录', () => {
  it('取现存会话里最晚的；过期还没清的也算；没有会话的不在结果里', async () => {
    const two = await insertUser(1, '2026-01-01Z')
    const expired = await insertUser(2, '2026-01-01Z')
    const none = await insertUser(3, '2026-01-01Z')
    await insertSession(two, '2026-12-20T00:00:00Z')
    await insertSession(two, '2026-12-31T00:00:00Z')
    await insertSession(expired, '2026-11-01T00:00:00Z', '2026-11-02')

    const seen = await repository.lastSeen([two, expired, none])

    expect(seen).toStrictEqual(
      new Map([
        [two, new Date('2026-12-31T00:00:00Z')],
        [expired, new Date('2026-11-01T00:00:00Z')],
      ]),
    )
  })

  it('没有编号就不查库', async () => {
    const spy = vi.spyOn(testApp.dataSource, 'query')
    expect(await repository.lastSeen([])).toStrictEqual(new Map())
    expect(spy).not.toHaveBeenCalled()
  })

  it.each([1, 50])('取一页 %i 人固定三条查询', async (count) => {
    await insertMany(count)
    const spy = vi.spyOn(testApp.dataSource, 'query')

    const { items } = await repository.page(1)
    await repository.lastSeen(items.map((row) => row.id))

    expect(items).toHaveLength(count)
    expect(spy).toHaveBeenCalledTimes(3)
  })
})
