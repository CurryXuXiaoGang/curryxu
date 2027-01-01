import { Injectable } from '@nestjs/common'
import { DataSource } from 'typeorm'

export const PAGE_SIZE = 50

export interface AccountRow {
  id: string
  nickname: string | null
  /** 原样的邮箱，出接口前要遮 */
  email: string
  createdAt: Date
}

const COLUMNS = 'id, nickname, email, created_at AS "createdAt"'

// 后台只读账号和会话，不写
@Injectable()
export class AdminRepository {
  constructor(private readonly dataSource: DataSource) {}

  async counts(start: Date, end: Date): Promise<{ total: number; new: number }> {
    const [row] = await this.dataSource.query<{ total: number; new: number }[]>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE created_at >= $1 AND created_at < $2)::int AS new
         FROM users`,
      [start, end],
    )
    return row
  }

  async page(page: number): Promise<{ items: AccountRow[]; total: number }> {
    const [{ total }] = await this.dataSource.query<{ total: number }[]>(
      'SELECT count(*)::int AS total FROM users',
    )
    const items = await this.dataSource.query<AccountRow[]>(
      `SELECT ${COLUMNS} FROM users ORDER BY created_at DESC, id DESC LIMIT ${PAGE_SIZE} OFFSET $1`,
      [(page - 1) * PAGE_SIZE],
    )
    return { items, total }
  }

  async account(id: string): Promise<AccountRow | null> {
    const rows = await this.dataSource.query<AccountRow[]>(
      `SELECT ${COLUMNS} FROM users WHERE id = $1`,
      [id],
    )
    return rows[0] ?? null
  }

  // 现存会话里最晚一次建立或续期。没有会话的账号不在结果里
  async lastSeen(userIds: string[]): Promise<Map<string, Date>> {
    if (userIds.length === 0) return new Map()
    const rows = await this.dataSource.query<{ userId: string; at: Date }[]>(
      `SELECT user_id AS "userId", max(updated_at) AS at FROM auth_sessions
        WHERE user_id = ANY($1::bigint[]) GROUP BY user_id`,
      [userIds],
    )
    return new Map(rows.map((row) => [row.userId, row.at]))
  }
}
