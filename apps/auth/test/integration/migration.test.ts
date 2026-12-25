import { DataSource } from 'typeorm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { dataSourceOptions } from '../../src/database'
import { createDatabase, databaseConfig } from './harness'

async function columns(dataSource: DataSource, table: string): Promise<unknown[]> {
  return dataSource.query(
    `SELECT column_name AS name, data_type AS type, character_maximum_length AS length,
            is_nullable AS nullable, column_default AS "default",
            identity_generation AS identity, identity_start AS start
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1
      ORDER BY ordinal_position`,
    [table],
  )
}

function column(name: string, type: string, extra: Record<string, unknown> = {}) {
  return {
    name,
    type,
    length: null,
    nullable: 'NO',
    default: null,
    identity: null,
    start: null,
    ...extra,
  }
}

const identity = (start: string) => column('id', 'bigint', { identity: 'BY DEFAULT', start })
const varchar = (name: string, length: number, extra: Record<string, unknown> = {}) =>
  column(name, 'character varying', { length, ...extra })
const time = (name: string, extra: Record<string, unknown> = {}) =>
  column(name, 'timestamp with time zone', extra)
const createdAt = [
  time('created_at', { default: 'now()' }),
  time('updated_at', { default: 'now()' }),
]

describe('账号表接收迁入的账号', () => {
  let dataSource: DataSource

  beforeAll(async () => {
    const name = await createDatabase({ migrate: false })
    dataSource = new DataSource(dataSourceOptions(databaseConfig(name)))
    await dataSource.initialize()
    await dataSource.runMigrations()
  })
  afterAll(async () => {
    await dataSource?.destroy()
  })

  it('users 表结构与约定 §12 一致', async () => {
    expect(await columns(dataSource, 'users')).toEqual([
      identity('10001'),
      varchar('email', 254),
      varchar('password_hash', 255),
      time('password_updated_at', { nullable: 'YES' }),
      varchar('nickname', 64, { nullable: 'YES' }),
      column('status', 'smallint', { default: '1' }),
      column('failed_login_count', 'smallint', { default: '0' }),
      time('locked_until', { nullable: 'YES' }),
      varchar('terms_version', 20, { nullable: 'YES' }),
      time('terms_agreed_at', { nullable: 'YES' }),
      ...createdAt,
    ])
    const constraints: { def: string }[] = await dataSource.query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conrelid = 'users'::regclass AND contype IN ('p', 'u') ORDER BY contype`,
    )
    expect(constraints.map((c) => c.def)).toEqual(['PRIMARY KEY (id)', 'UNIQUE (email)'])
  })

  it('其余三张表的结构与索引', async () => {
    expect(await columns(dataSource, 'auth_verification_codes')).toEqual([
      identity('1'),
      varchar('email', 254),
      varchar('purpose', 20),
      varchar('code_hash', 64),
      time('expires_at'),
      column('attempts', 'smallint', { default: '0' }),
      time('consumed_at', { nullable: 'YES' }),
      ...createdAt,
    ])
    expect(await columns(dataSource, 'auth_sessions')).toEqual([
      identity('1'),
      column('user_id', 'bigint'),
      column('token_hash', 'character', { length: 64 }),
      time('expires_at'),
      ...createdAt,
    ])
    expect(await columns(dataSource, 'auth_email_quota')).toEqual([identity('1'), ...createdAt])

    const indexes: { indexdef: string }[] = await dataSource.query(
      `SELECT indexdef FROM pg_indexes
        WHERE tablename IN ('auth_sessions', 'auth_verification_codes')`,
    )
    const defs = indexes.map((i) => i.indexdef).join('\n')
    expect(defs).toContain('USING btree (email, purpose, created_at)')
    expect(defs).toContain('USING btree (user_id)')
    expect(defs).toMatch(/UNIQUE INDEX .* USING btree \(token_hash\)/)
  })

  it('会话令牌摘要唯一，删用户级联删会话', async () => {
    const [user] = await dataSource.query(
      `INSERT INTO users (id, email, password_hash) VALUES (8, 'b@example.com', 'x') RETURNING id`,
    )
    const insert = `INSERT INTO auth_sessions (user_id, token_hash, expires_at)
                    VALUES ($1, $2, now())`
    await dataSource.query(insert, [user.id, 'a'.repeat(64)])
    await expect(dataSource.query(insert, [user.id, 'a'.repeat(64)])).rejects.toMatchObject({
      driverError: { code: '23505' },
    })
    await dataSource.query('DELETE FROM users WHERE id = $1', [user.id])
    expect(await dataSource.query('SELECT id FROM auth_sessions')).toEqual([])
  })

  it('迁移后新账号编号与重复执行', async () => {
    await dataSource.query(
      `INSERT INTO users (id, email, password_hash) VALUES (7, 'a@example.com', 'scrypt$x')`,
    )
    const before = await dataSource.query('SELECT * FROM users ORDER BY id')

    expect(await dataSource.showMigrations()).toBe(false)
    expect(await dataSource.runMigrations()).toEqual([])
    expect(await dataSource.query('SELECT * FROM users ORDER BY id')).toEqual(before)

    const [created] = await dataSource.query(
      `INSERT INTO users (email, password_hash) VALUES ('new@example.com', 'x') RETURNING id`,
    )
    expect(created.id).toBe('10001')
  })

  it('实体定义与迁移建出的表一致', async () => {
    const diff = await dataSource.driver.createSchemaBuilder().log()
    expect(diff.upQueries.map((q) => q.query)).toEqual([])
  })
})
