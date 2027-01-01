import { Inject, Injectable } from '@nestjs/common'
import { AUTH_CONFIG, type AuthConfig } from '../config'
import { logFailure, logger } from '../logging'
import { OwnerTokenService } from '../tokens/owner-token.service'
import { SiteClient, type SiteReply } from './site-client'
import { SITE_TARGETS, type Site } from './site-targets'
import { type BlogTodo, parseBlogTodo, parseSecretaryTodo, type SecretaryTodo } from './todo-parse'

export type Block<T> = ({ status: 'ok' } & T) | { status: 'not_ready' | 'unavailable' }

// 取来的内容只在这一次请求里经过：不存，日志里只有站名和原因
@Injectable()
export class TodoService {
  constructor(
    private readonly client: SiteClient,
    private readonly tokens: OwnerTokenService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  async todo(ownerId: string): Promise<{ secretary: Block<SecretaryTodo>; blog: Block<BlogTodo> }> {
    const [secretary, blog] = await Promise.all([
      this.block(ownerId, 'secretary', parseSecretaryTodo),
      this.block(ownerId, 'blog', parseBlogTodo),
    ])
    return { secretary, blog }
  }

  private async block<T>(
    ownerId: string,
    site: Site,
    parse: (body: unknown) => T | null,
  ): Promise<Block<T>> {
    const { origin, prefix, audience } = SITE_TARGETS[site]
    let reply: SiteReply
    try {
      const token = await this.tokens.sign(ownerId, audience)
      reply = await this.client.get(`${this.config[origin]}${prefix}todo`, token)
    } catch (error) {
      // 一个站的意外不能带垮另一个站
      logFailure('owner_query_failed', error)
      return { status: 'unavailable' }
    }
    if (!reply.ok && reply.httpStatus === 404) return { status: 'not_ready' }
    const data = reply.ok ? parse(reply.body) : null
    if (data !== null) return { ...data, status: 'ok' }
    const reason = reply.ok
      ? { errorName: 'InvalidReply' }
      : { httpStatus: reply.httpStatus, errorName: reply.errorName }
    logger.warn({ event: 'owner_query_failed', site, ...reason }, 'Admin')
    return { status: 'unavailable' }
  }
}
