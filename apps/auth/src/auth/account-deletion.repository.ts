import { randomUUID } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { EVENT_TARGETS } from '../account-events/event-targets'
import type { Clock } from '../clock'
import { AccountEvent } from '../entities/account-event.entity'

@Injectable()
export class AccountDeletionRepository {
  constructor(private readonly dataSource: DataSource) {}

  // 返回 false：账号或会话已失效，什么都没改
  deleteAccount(
    { userId, sessionId }: { userId: string; sessionId: string },
    clock: Clock,
  ): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      // 先锁账号行，和重置密码一样按「账号 → 会话」的顺序加锁，两者不会互相死锁
      const users = await manager.query<{ email: string }[]>(
        'SELECT email FROM users WHERE id = $1 AND status = 1 FOR UPDATE',
        [userId],
      )
      if (users.length === 0) return false
      // 拿到锁之前会话可能已经退出或到期；时间也要在锁后取，等锁期间到期的才挡得住
      const now = clock.now()
      const sessions = await manager.query<unknown[]>(
        'SELECT 1 FROM auth_sessions WHERE id = $1 AND user_id = $2 AND expires_at > $3',
        [sessionId, userId, now],
      )
      if (sessions.length === 0) return false

      await manager.query('DELETE FROM auth_verification_codes WHERE email = $1', [users[0].email])
      // 会话随账号级联删除
      await manager.query('DELETE FROM users WHERE id = $1', [userId])
      await manager.insert(
        AccountEvent,
        Object.keys(EVENT_TARGETS).map((target) => ({
          id: randomUUID(),
          userId,
          type: 'account.deleted',
          target,
          attempts: 0,
          nextAttemptAt: now,
          createdAt: now,
          updatedAt: now,
        })),
      )
      return true
    })
  }
}
