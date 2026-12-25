import { Injectable } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { AccountEvent } from '../entities/account-event.entity'

type EventKey = Pick<AccountEvent, 'id' | 'userId'>

@Injectable()
export class AccountEventRepository {
  constructor(private readonly dataSource: DataSource) {}

  // 系统任务，要发全部用户的待发事件，所以不带 user_id。
  // 领取即把下次时间推到租期末尾并提交，发请求时不持有行锁
  async claimDue(now: Date, leaseUntil: Date, limit: number): Promise<AccountEvent[]> {
    const [rows] = await this.dataSource.query<[AccountEvent[], number]>(
      `UPDATE account_events SET next_attempt_at = $2, updated_at = $1
        WHERE id IN (
          SELECT id FROM account_events
           WHERE next_attempt_at <= $1
           ORDER BY next_attempt_at
           LIMIT $3
             FOR UPDATE SKIP LOCKED
        )
       RETURNING id, user_id AS "userId", type, target, attempts,
         next_attempt_at AS "nextAttemptAt", created_at AS "createdAt", updated_at AS "updatedAt"`,
      [now, leaseUntil, limit],
    )
    return rows
  }

  async remove({ id, userId }: EventKey): Promise<void> {
    await this.repo().delete({ id, userId })
  }

  async markFailed(
    { id, userId }: EventKey,
    attempts: number,
    nextAttemptAt: Date,
    now: Date,
  ): Promise<void> {
    await this.repo().update({ id, userId }, { attempts, nextAttemptAt, updatedAt: now })
  }

  private repo() {
    return this.dataSource.getRepository(AccountEvent)
  }
}
