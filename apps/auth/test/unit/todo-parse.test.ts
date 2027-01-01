import { describe, expect, it } from 'vitest'
import { parseBlogTodo, parseSecretaryTodo } from '../../src/admin/todo-parse'

const AT = '2027-01-01T03:04:05Z'
const plugin = { name: '记账', authorName: null, submittedAt: AT, isUpdate: false }
const report = { name: '天气', count: 2, latestAt: '2027-01-01T03:04:05.123456+00:00' }
const post = { id: 'a1-B2', title: '第一篇', penName: '笔名', submittedAt: AT, isUpdate: true }
const profile = { penName: '旧名', proposedPenName: '新名', submittedAt: AT }

const secretary = { plugins: [plugin], pluginsTotal: 1, reports: [report], reportsTotal: 1 }
const blog = { posts: [post], postsTotal: 1, profiles: [profile], profilesTotal: 1 }

describe('子站回复的校验', () => {
  it('合格的原样收下', () => {
    expect(parseSecretaryTodo(secretary)).toStrictEqual(secretary)
    expect(parseBlogTodo(blog)).toStrictEqual(blog)
    expect(parseBlogTodo({ ...blog, commentsTotal: 3 })).toStrictEqual({
      ...blog,
      commentsTotal: 3,
    })
  })

  it('约定外的字段一个也不透传', () => {
    const extra = { userId: '7', email: 'a@example.com', url: 'https://evil.example' }
    expect(
      parseSecretaryTodo({ ...secretary, ...extra, plugins: [{ ...plugin, ...extra }] }),
    ).toStrictEqual(secretary)
    expect(parseBlogTodo({ ...blog, ...extra, posts: [{ ...post, ...extra }] })).toStrictEqual(blog)
  })

  it('列表超过 50 条截到 50，总数保持', () => {
    const parsed = parseSecretaryTodo({
      ...secretary,
      plugins: Array.from({ length: 51 }, () => plugin),
      pluginsTotal: 60,
    })
    expect(parsed?.plugins).toHaveLength(50)
    expect(parsed?.pluginsTotal).toBe(60)
  })

  it('文字超过 200 个字符截断，不切开代理对', () => {
    const parsed = parseBlogTodo({ ...blog, posts: [{ ...post, title: '😀'.repeat(201) }] })
    expect(parsed?.posts[0].title).toBe('😀'.repeat(200))
  })

  it('标题里的标签当普通文字', () => {
    const title = '<img src=x onerror=alert(1)>'
    expect(parseBlogTodo({ ...blog, posts: [{ ...post, title }] })?.posts[0].title).toBe(title)
  })

  it.each<[string, unknown]>([
    ['不是对象', []],
    ['null', null],
    ['字符串', 'ok'],
    ['缺列表', { pluginsTotal: 0, reports: [], reportsTotal: 0 }],
    ['列表不是数组', { ...secretary, plugins: {} }],
    ['条目不是对象', { ...secretary, plugins: [null] }],
    ['缺名字', { ...secretary, plugins: [{ ...plugin, name: undefined }] }],
    ['名字不是字符串', { ...secretary, plugins: [{ ...plugin, name: 1 }] }],
    ['作者名缺失', { ...secretary, plugins: [{ ...plugin, authorName: undefined }] }],
    ['时间非法', { ...secretary, plugins: [{ ...plugin, submittedAt: '昨天' }] }],
    [
      '时间不带时区',
      { ...secretary, plugins: [{ ...plugin, submittedAt: '2027-01-01T03:04:05' }] },
    ],
    ['月份越界', { ...secretary, plugins: [{ ...plugin, submittedAt: '2027-13-01T03:04:05Z' }] }],
    ['布尔不是布尔', { ...secretary, plugins: [{ ...plugin, isUpdate: 'false' }] }],
    ['次数是负数', { ...secretary, reports: [{ ...report, count: -1 }] }],
    ['总数是小数', { ...secretary, pluginsTotal: 1.5 }],
    ['总数是字符串', { ...secretary, reportsTotal: '1' }],
  ])('秘书：%s → 不合格', (_name, body) => {
    expect(parseSecretaryTodo(body)).toBeNull()
  })

  it.each(['../x', 'a?b=1', 'a#b', 'a_b', 'a b', '中文', '', 'a'.repeat(201)])(
    '博客：提交编号 %j → 不合格',
    (id) => {
      expect(parseBlogTodo({ ...blog, posts: [{ ...post, id }] })).toBeNull()
    },
  )

  it.each<[string, unknown]>([
    ['缺资料列表', { posts: [], postsTotal: 0, profilesTotal: 0 }],
    ['笔名缺失', { ...blog, posts: [{ ...post, penName: null }] }],
    ['评论数不是数', { ...blog, commentsTotal: null }],
  ])('博客：%s → 不合格', (_name, body) => {
    expect(parseBlogTodo(body)).toBeNull()
  })
})
