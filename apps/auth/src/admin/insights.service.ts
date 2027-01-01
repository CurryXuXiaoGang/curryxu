import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import { CLOCK, type Clock } from '../clock'
import { type AccountRow, AdminRepository, PAGE_SIZE } from './admin.repository'
import {
  parseBlogOverview,
  parseBlogRows,
  parseBlogUser,
  parseSecretaryOverview,
  parseSecretaryRows,
  parseSecretaryUser,
} from './insights-parse'
import { maskEmail } from './mask-email'
import type { Days } from './params'
import { range } from './range'
import { type Block, SiteBlockService, type SiteCall } from './site-block.service'

// 账号编号列是 bigint：超过上限的不会有这个账号，不拿去查库
const MAX_ID = 9223372036854775807n

const overviewOf =
  (days: Days): SiteCall =>
  (client, base, token) =>
    client.get(`${base}overview?days=${days}`, token)

// 账号编号只放在请求正文里
const ask =
  (path: 'users' | 'user', body: object): SiteCall =>
  (client, base, token) =>
    client.post(`${base}${path}`, token, body)

// 出接口的账号字段只有这几项
function account(row: AccountRow, lastSeenAt: Date | undefined) {
  return {
    id: row.id,
    nickname: row.nickname,
    email: maskEmail(row.email),
    createdAt: row.createdAt,
    lastSeenAt: lastSeenAt ?? null,
  }
}

const found = <T>(block: Block<{ rows: Map<string, T> }>, id: string): T | null =>
  block.status === 'ok' ? (block.rows.get(id) ?? null) : null

@Injectable()
export class InsightsService {
  constructor(
    private readonly accounts: AdminRepository,
    private readonly sites: SiteBlockService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async overview(ownerId: string, days: Days) {
    const { from, to, start, end } = range(this.clock.now(), days)
    const call = overviewOf(days)
    const [users, secretary, blog] = await Promise.all([
      this.accounts.counts(start, end),
      this.sites.block(ownerId, 'secretary', call, parseSecretaryOverview),
      this.sites.block(ownerId, 'blog', call, parseBlogOverview),
    ])
    return { from, to, users, secretary, blog }
  }

  async users(ownerId: string, page: number) {
    const { items, total } = await this.accounts.page(page)
    const ids = items.map((row) => row.id)
    const call = ask('users', { ids })
    // 空页没有可问的编号
    const none = { status: 'ok' as const, rows: new Map<string, never>() }
    const [lastSeen, secretary, blog] = await Promise.all([
      this.accounts.lastSeen(ids),
      ids.length ? this.sites.block(ownerId, 'secretary', call, parseSecretaryRows(ids)) : none,
      ids.length ? this.sites.block(ownerId, 'blog', call, parseBlogRows(ids)) : none,
    ])
    return {
      items: items.map((row) => ({
        ...account(row, lastSeen.get(row.id)),
        secretary: found(secretary, row.id),
        blog: found(blog, row.id),
      })),
      page,
      pageSize: PAGE_SIZE,
      total,
      secretaryStatus: secretary.status,
      blogStatus: blog.status,
    }
  }

  async user(ownerId: string, id: string) {
    const row = BigInt(id) > MAX_ID ? null : await this.accounts.account(id)
    if (row === null) throw new NotFoundException()
    const call = ask('user', { id })
    const [lastSeen, secretary, blog] = await Promise.all([
      this.accounts.lastSeen([id]),
      this.sites.block(ownerId, 'secretary', call, parseSecretaryUser),
      this.sites.block(ownerId, 'blog', call, parseBlogUser),
    ])
    return { user: account(row, lastSeen.get(id)), secretary, blog }
  }
}
