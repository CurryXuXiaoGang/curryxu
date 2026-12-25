import { Injectable } from '@nestjs/common'
import { DataSource, LessThan } from 'typeorm'
import { EmailQuota } from '../entities/email-quota.entity'

// 任意固定值即可，只要本库里没有别处用同一个建议锁键
const QUOTA_LOCK_KEY = 4_000_001

@Injectable()
export class EmailQuotaRepository {
  constructor(private readonly dataSource: DataSource) {}

  // 锁到事务结束：数行数和插入之间不会有别的请求插进来
  reserve(since: Date, limit: number, now: Date): Promise<string | null> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1)', [QUOTA_LOCK_KEY])
      const [{ used }] = await manager.query<[{ used: number }]>(
        'SELECT count(*)::int AS used FROM auth_email_quota WHERE created_at > $1',
        [since],
      )
      if (used >= limit) return null
      const [{ id }] = await manager.query<[{ id: string }]>(
        'INSERT INTO auth_email_quota (created_at, updated_at) VALUES ($1, $1) RETURNING id',
        [now],
      )
      return id
    })
  }

  async release(id: string): Promise<void> {
    await this.dataSource.getRepository(EmailQuota).delete({ id })
  }

  async deleteCreatedBefore(before: Date): Promise<void> {
    await this.dataSource.getRepository(EmailQuota).delete({ createdAt: LessThan(before) })
  }
}
