import type { SiteStatus, Todo } from '../../lib/admin-api/types'
import { siteCount } from './groups'
import { text } from './text'

/** 总览的大标题和小字：直接说结论，没查到的站点名说清楚，不能当成没有事 */
export function verdict(todo: Todo): { title: string; sub: string; total: number } {
  const sites = [
    { name: text.secretary, status: todo.secretary.status, count: siteCount(todo, 'secretary') },
    { name: text.blog, status: todo.blog.status, count: siteCount(todo, 'blog') },
  ]
  const read = sites.filter((site) => site.status === 'ok')
  const missing = sites.filter((site) => site.status !== 'ok')
  const total = read.reduce((sum, site) => sum + site.count, 0)
  const state = (site: { name: string; status: SiteStatus }) =>
    `${site.name}${text.state[site.status]}`

  if (total > 0) {
    return {
      total,
      title: text.waitingTitle(total),
      sub:
        read.map((site) => text.siteCount(site.name, site.count)).join('，') +
        missing.map((site) => `；${state(site)}${text.notCounted}`).join(''),
    }
  }
  if (missing.length === 0) return { total, title: text.nothingTitle, sub: text.allChecked }
  if (read.length === 0) {
    return {
      total,
      title: text.noneRead(missing.map((site) => site.name).join('和')),
      sub: `${missing.map(state).join('，')}。${text.unseen}`,
    }
  }
  return {
    total,
    title: text.partRead(read[0].name, missing[0].name),
    sub: `${state(missing[0])}，那边${text.unseen}`,
  }
}
