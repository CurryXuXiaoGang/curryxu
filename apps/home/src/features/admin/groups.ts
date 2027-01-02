import type { Todo } from '../../lib/admin-api/types'
import { origins } from '../../lib/config/origins'
import { recent } from './format'
import { text } from './text'

export interface Row {
  key: string
  title: string
  tag: string
  meta: string
  href: string
  action: string
}

export const BLOG_ADMIN = `${origins.blog}/write/admin`
export const PLUGIN_REVIEW = `${origins.secretary}/plugin/market-review`
const BLOG_COMMENTS = `${origins.blog}/write/comments`

export type Site = 'secretary' | 'blog'

/** 一类事：列出来的行和总条数；没列全时用 moreHref 链到原站 */
export interface Group {
  rows: Row[]
  total: number
  moreHref?: string
}

function blogGroups({ blog }: Todo): Group[] {
  if (blog.status !== 'ok') return []
  const posts = blog.posts.map((post) => ({
    key: `post:${post.id}`,
    title: post.title,
    tag: post.isUpdate ? text.editedPost : text.newPost,
    meta: `${post.penName}，${recent(post.submittedAt)} 提交`,
    href: `${BLOG_ADMIN}/review?id=${encodeURIComponent(post.id)}`,
    action: text.review,
  }))
  const profiles = blog.profiles.map((profile, i) => ({
    key: `profile:${i}`,
    title:
      profile.penName === profile.proposedPenName
        ? `「${profile.penName}」修改了简介`
        : `想改笔名：${profile.penName} → ${profile.proposedPenName}`,
    tag: profile.penName === profile.proposedPenName ? text.bioChange : text.penNameChange,
    meta: `${recent(profile.submittedAt)} 提交`,
    href: BLOG_ADMIN,
    action: text.review,
  }))
  const all: Group[] = [
    { rows: posts, total: blog.postsTotal, moreHref: BLOG_ADMIN },
    { rows: profiles, total: blog.profilesTotal, moreHref: BLOG_ADMIN },
  ]
  if (blog.commentsTotal) {
    const comments = {
      key: 'comments',
      title: `${blog.commentsTotal} 条评论待审核`,
      tag: text.comment,
      meta: '',
      href: BLOG_COMMENTS,
      action: text.review,
    }
    // 评论只给总数，一行代表全部
    all.push({ rows: [comments], total: blog.commentsTotal })
  }
  return all
}

function secretaryGroups({ secretary }: Todo): Group[] {
  if (secretary.status !== 'ok') return []
  const plugins = secretary.plugins.map((plugin, i) => ({
    key: `plugin:${i}`,
    title: `「${plugin.name}」`,
    tag: plugin.isUpdate ? text.pluginUpdate : text.newPlugin,
    meta: [plugin.authorName, `${recent(plugin.submittedAt)} 送审`].filter(Boolean).join('，'),
    href: PLUGIN_REVIEW,
    action: text.review,
  }))
  const reports = secretary.reports.map((report, i) => ({
    key: `report:${i}`,
    title: `「${report.name}」被反映 ${report.count} 个问题`,
    tag: text.report,
    meta: `最近一条 ${recent(report.latestAt)}`,
    href: PLUGIN_REVIEW,
    action: text.look,
  }))
  return [
    { rows: plugins, total: secretary.pluginsTotal, moreHref: PLUGIN_REVIEW },
    { rows: reports, total: secretary.reportsTotal, moreHref: PLUGIN_REVIEW },
  ]
}

export const siteGroups = (todo: Todo, site: Site) =>
  site === 'blog' ? blogGroups(todo) : secretaryGroups(todo)

export const siteCount = (todo: Todo, site: Site) =>
  siteGroups(todo, site).reduce((sum, { total }) => sum + total, 0)
