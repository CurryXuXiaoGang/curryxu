import { DataSource, type DataSourceOptions } from 'typeorm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { dataSourceOptions } from '../../src/database'
import { createDatabase, databaseConfig } from './harness'

type MixedList = Extract<NonNullable<DataSourceOptions['migrations']>, unknown[]>

async function userIndexes(dataSource: DataSource): Promise<string[]> {
  const rows: { indexname: string }[] = await dataSource.query(
    `SELECT indexname FROM pg_indexes WHERE tablename = 'users'`,
  )
  return rows.map((row) => row.indexname)
}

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
      column('nickname_rev', 'integer', { default: '0' }),
      varchar('language', 2, { nullable: 'YES' }),
      column('language_rev', 'integer', { default: '0' }),
    ])
    const constraints: { def: string }[] = await dataSource.query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conrelid = 'users'::regclass AND contype IN ('p', 'u') ORDER BY contype`,
    )
    expect(constraints.map((c) => c.def)).toEqual(['PRIMARY KEY (id)', 'UNIQUE (email)'])
  })

  it('网页保存账号语言：不认识的值，数据库约束也只接受 zh 和 en', async () => {
    // 指定编号，免得占掉后面用例要看的 10001
    await dataSource.query(
      `INSERT INTO users (id, email, password_hash, language)
       VALUES (6, 'lang@example.com', 'x', 'en')`,
    )

    await expect(
      dataSource.query(`UPDATE users SET language = 'fr' WHERE id = 6`),
    ).rejects.toMatchObject({
      driverError: { code: '23514', constraint: 'users_language_check' },
    })
    await dataSource.query(`DELETE FROM users WHERE id = 6`)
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
      time('mfa_at', { nullable: 'YES' }),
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

  it('注销通知不丢失：account_events 的结构与索引', async () => {
    expect(await columns(dataSource, 'account_events')).toEqual([
      column('id', 'uuid'),
      column('user_id', 'bigint'),
      varchar('type', 32),
      varchar('target', 32),
      column('attempts', 'integer', { default: '0' }),
      time('next_attempt_at'),
      ...createdAt,
    ])

    const indexes: { indexdef: string }[] = await dataSource.query(
      `SELECT indexdef FROM pg_indexes WHERE tablename = 'account_events'`,
    )
    const defs = indexes.map((i) => i.indexdef).join('\n')
    expect(defs).toContain(
      'idx_account_events_user_id ON public.account_events USING btree (user_id)',
    )
    expect(defs).toContain(
      'idx_account_events_next_attempt_at ON public.account_events USING btree (next_attempt_at)',
    )
    // 外键会让事件随账号一起被删掉，通知就丢了
    const constraints: { name: string; type: string }[] = await dataSource.query(
      `SELECT conname AS name, contype AS type FROM pg_constraint
        WHERE conrelid = 'account_events'::regclass AND contype IN ('p', 'f')`,
    )
    expect(constraints).toEqual([{ name: 'account_events_pkey', type: 'p' }])

    await dataSource.query(
      `INSERT INTO account_events (id, user_id, type, target, next_attempt_at)
       VALUES ('00000000-0000-4000-8000-000000000001', 7, 'account.deleted', 'mysecretary', now())`,
    )
    const before = await dataSource.query('SELECT * FROM account_events')
    expect(await dataSource.runMigrations()).toEqual([])
    expect(await dataSource.query('SELECT * FROM account_events')).toEqual(before)
  })

  it('验证器密钥加密存放：user_totp 与 totp_recovery_codes 的结构、索引与级联删除', async () => {
    expect(await columns(dataSource, 'user_totp')).toEqual([
      column('user_id', 'bigint'),
      varchar('secret_ciphertext', 255),
      time('pending_expires_at', { nullable: 'YES' }),
      time('enabled_at', { nullable: 'YES' }),
      column('last_used_step', 'bigint', { nullable: 'YES' }),
      column('failed_count', 'smallint', { default: '0' }),
      time('failed_window_started_at', { nullable: 'YES' }),
      ...createdAt,
    ])
    expect(await columns(dataSource, 'totp_recovery_codes')).toEqual([
      identity('1'),
      column('user_id', 'bigint'),
      column('code_hash', 'character', { length: 64 }),
      time('used_at', { nullable: 'YES' }),
      ...createdAt,
    ])

    const constraints: { def: string }[] = await dataSource.query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conrelid IN ('user_totp'::regclass, 'totp_recovery_codes'::regclass)
          AND contype IN ('p', 'f') ORDER BY conrelid::regclass::text, contype`,
    )
    const cascade = 'FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE'
    expect(constraints.map((c) => c.def)).toEqual([
      cascade,
      'PRIMARY KEY (id)',
      cascade,
      'PRIMARY KEY (user_id)',
    ])
    const indexes: { indexdef: string }[] = await dataSource.query(
      `SELECT indexdef FROM pg_indexes WHERE tablename = 'totp_recovery_codes'`,
    )
    expect(indexes.map((i) => i.indexdef).join('\n')).toContain('USING btree (user_id)')

    await dataSource.query(
      `INSERT INTO users (id, email, password_hash) VALUES (9, 'c@example.com', 'x')`,
    )
    await dataSource.query(`INSERT INTO user_totp (user_id, secret_ciphertext) VALUES (9, 'x')`)
    await dataSource.query(`INSERT INTO totp_recovery_codes (user_id, code_hash) VALUES (9, $1)`, [
      'a'.repeat(64),
    ])
    await dataSource.query('DELETE FROM users WHERE id = 9')
    expect(await dataSource.query('SELECT user_id FROM user_totp')).toEqual([])
    expect(await dataSource.query('SELECT id FROM totp_recovery_codes')).toEqual([])
  })

  it('访问令牌带昵称修改次数：从未改过，上线前就有的账号迁移后为 0', async () => {
    const options = dataSourceOptions(databaseConfig(await createDatabase({ migrate: false })))
    const all = options.migrations as MixedList
    const before = new DataSource({ ...options, migrations: all.slice(0, 3) })
    await before.initialize()
    try {
      await before.runMigrations()
      await before.query(`INSERT INTO users (email, password_hash) VALUES ('old@example.com', 'x')`)
    } finally {
      await before.destroy()
    }

    const after = new DataSource(options)
    await after.initialize()
    try {
      await after.runMigrations()
      expect(await after.query('SELECT nickname_rev FROM users')).toEqual([{ nickname_rev: 0 }])
      // 最新的一个只加索引
      await after.undoLastMigration()
      expect(await userIndexes(after)).not.toContain('idx_users_created_at')
      await after.undoLastMigration()
      expect(await columns(after, 'users')).not.toContainEqual(
        expect.objectContaining({ name: 'language_rev' }),
      )
      await after.undoLastMigration()
      expect(await columns(after, 'users')).not.toContainEqual(
        expect.objectContaining({ name: 'language' }),
      )
      await after.undoLastMigration()
      expect(await columns(after, 'users')).not.toContainEqual(
        expect.objectContaining({ name: 'nickname_rev' }),
      )
    } finally {
      await after.destroy()
    }
  })

  it('账号语言的更新计数：已有语言的账号', async () => {
    const options = dataSourceOptions(databaseConfig(await createDatabase({ migrate: false })))
    const all = options.migrations as MixedList
    const before = new DataSource({ ...options, migrations: all.slice(0, 5) })
    await before.initialize()
    try {
      await before.runMigrations()
      await before.query(
        `INSERT INTO users (email, password_hash, language)
         VALUES ('alice@example.com', 'x', 'en'), ('bob@example.com', 'x', NULL)`,
      )
    } finally {
      await before.destroy()
    }

    const after = new DataSource(options)
    await after.initialize()
    try {
      await after.runMigrations()
      expect(await after.query('SELECT email, language_rev FROM users ORDER BY email')).toEqual([
        { email: 'alice@example.com', language_rev: 1 },
        { email: 'bob@example.com', language_rev: 0 },
      ])
    } finally {
      await after.destroy()
    }
  })

  // 发布时先迁移后换服务，回退也不回退数据库：旧版的语句要在新表结构上照常执行
  it('账号语言的更新计数：旧版登录服务的注册和保存语言在新表结构上不报错', async () => {
    const migrated = new DataSource(dataSourceOptions(databaseConfig(await createDatabase())))
    await migrated.initialize()
    try {
      const now = new Date()
      // 两条语句照抄加列之前的登录服务实际发出的 SQL
      const [{ id }] = await migrated.query(
        `INSERT INTO "users"("id", "email", "password_hash", "password_updated_at", "nickname",
           "nickname_rev", "status", "failed_login_count", "locked_until", "terms_version",
           "terms_agreed_at", "created_at", "updated_at", "language")
         VALUES (DEFAULT, $1, $2, DEFAULT, $3, DEFAULT, DEFAULT, DEFAULT, DEFAULT, $4, $5, $6, $7, DEFAULT)
         RETURNING "id", "nickname_rev", "status", "failed_login_count", "created_at", "updated_at"`,
        ['old@example.com', 'x', '小艾', 'v', now, now, now],
      )
      await migrated.query(
        `UPDATE "users" SET "language" = $1, "updated_at" = $2 WHERE ("id" = $3 AND "status" = $4)`,
        ['en', now, id, 1],
      )

      expect(await migrated.query('SELECT language, language_rev FROM users')).toEqual([
        { language: 'en', language_rev: 0 },
      ])
    } finally {
      await migrated.destroy()
    }
  })

  it('名单用的索引只是加上去的：退掉再执行一遍，账号不变', async () => {
    const migrated = new DataSource(dataSourceOptions(databaseConfig(await createDatabase())))
    await migrated.initialize()
    try {
      await migrated.query(
        `INSERT INTO users (email, password_hash) VALUES ('alice@example.com', 'x')`,
      )
      const before = await migrated.query('SELECT * FROM users')
      const [index] = (await migrated.query(
        `SELECT indexdef FROM pg_indexes WHERE indexname = 'idx_users_created_at'`,
      )) as { indexdef: string }[]
      expect(index.indexdef).toContain('ON public.users USING btree (created_at, id)')

      await migrated.undoLastMigration()
      expect(await userIndexes(migrated)).not.toContain('idx_users_created_at')
      expect(await migrated.runMigrations()).toHaveLength(1)
      expect(await userIndexes(migrated)).toContain('idx_users_created_at')
      expect(await migrated.query('SELECT * FROM users')).toEqual(before)
    } finally {
      await migrated.destroy()
    }
  })

  it('实体定义与迁移建出的表一致', async () => {
    const diff = await dataSource.driver.createSchemaBuilder().log()
    expect(diff.upQueries.map((q) => q.query)).toEqual([])
  })
})
