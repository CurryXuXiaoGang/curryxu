import { Injectable } from '@nestjs/common'
import { type Block, SiteBlockService, type SiteCall } from './site-block.service'
import { type BlogTodo, parseBlogTodo, parseSecretaryTodo, type SecretaryTodo } from './todo-parse'

const todo: SiteCall = (client, base, token) => client.get(`${base}todo`, token)

@Injectable()
export class TodoService {
  constructor(private readonly sites: SiteBlockService) {}

  async todo(ownerId: string): Promise<{ secretary: Block<SecretaryTodo>; blog: Block<BlogTodo> }> {
    const [secretary, blog] = await Promise.all([
      this.sites.block(ownerId, 'secretary', todo, parseSecretaryTodo),
      this.sites.block(ownerId, 'blog', todo, parseBlogTodo),
    ])
    return { secretary, blog }
  }
}
