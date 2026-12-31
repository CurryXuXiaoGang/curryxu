import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common'
import { Interval } from '@nestjs/schedule'
import { DataSource } from 'typeorm'
import { CLOCK, type Clock } from '../clock'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import type { AccountEvent } from '../entities/account-event.entity'
import { KeyedQueue } from '../keyed-queue'
import { logFailure } from '../logging'
import { EventTokenService } from '../tokens/event-token.service'
import { AccountEventSender, type SendResult } from './account-event-sender'
import { AccountEventRepository } from './account-event.repository'
import { findEventTarget } from './event-targets'
import { retryDelaySeconds } from './retry-delay'
import { logStuck } from './stuck-log'

const SCAN_INTERVAL_MS = 10_000
const CONNECT_POLL_MS = 100
// 须远大于发送超时，发送中的事件才不会被下一次扫描再领走
const LEASE_MS = 60_000
const BATCH_SIZE = 20

@Injectable()
export class AccountEventDispatcher implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly scans = new KeyedQueue()
  private connectTimer?: NodeJS.Timeout
  private stopped = false

  constructor(
    private readonly events: AccountEventRepository,
    private readonly tokens: EventTokenService,
    private readonly sender: AccountEventSender,
    private readonly dataSource: DataSource,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  // 库在后台连接，启动时的那次扫描要等它连上，又不能拖住启动
  onApplicationBootstrap(): void {
    if (this.stopped) return
    if (this.dataSource.isInitialized) return this.trigger()
    this.connectTimer = setTimeout(() => this.onApplicationBootstrap(), CONNECT_POLL_MS)
  }

  // 等进行中的扫描结束，之后 TypeORM 才能关连接
  async onModuleDestroy(): Promise<void> {
    this.stopped = true
    clearTimeout(this.connectTimer)
    await this.scans.run('scan', async () => {})
  }

  trigger(): void {
    void this.scan()
  }

  @Interval(SCAN_INTERVAL_MS)
  scan(): Promise<void> {
    return this.scans.run('scan', () => this.scanNow())
  }

  private async scanNow(): Promise<void> {
    // 没连上时不查：否则每次扫描都记一条错误，连库失败本身已经有日志
    if (this.stopped || !this.dataSource.isInitialized) return
    try {
      const now = this.clock.now()
      const leaseUntil = new Date(now.getTime() + LEASE_MS)
      const due = await this.events.claimDue(now, leaseUntil, BATCH_SIZE)
      await Promise.all(due.map((event) => this.deliver(event)))
    } catch (error) {
      logFailure('account_event_scan_failed', error)
    }
  }

  // 自己接住错误：一条写库失败不能让扫描在其余发送完成前就结束
  private async deliver(event: AccountEvent): Promise<void> {
    try {
      const result = await this.send(event)
      if (result.ok) return await this.events.remove(event)

      const attempts = event.attempts + 1
      const now = this.clock.now()
      const nextAttemptAt = new Date(now.getTime() + retryDelaySeconds(attempts) * 1000)
      // 先记日志：写库一直失败时，这行是唯一能看出事件卡住的地方
      logStuck({ ...event, attempts }, result, now)
      await this.events.markFailed(event, attempts, nextAttemptAt, now)
    } catch (error) {
      logFailure('account_event_scan_failed', error)
    }
  }

  private async send(event: AccountEvent): Promise<SendResult> {
    const target = findEventTarget(event.target)
    // 不签令牌也不发：不知道该交给谁
    if (!target) return { ok: false, errorName: 'UnknownTarget' }
    try {
      const token = await this.tokens.sign(event, target.audience)
      return await this.sender.send(this.config[target.origin] + target.path, token)
    } catch (error) {
      return { ok: false, errorName: error instanceof Error ? error.name : 'Error' }
    }
  }
}
