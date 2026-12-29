// 组件测试与端到端测试共用的编造数据，格式见 docs/contracts/daily-digest.md。
// 只放纯数据、不 import：端到端测试由 Node 直接去掉类型后加载

export const INDEX = { version: 1, dates: ['2026-12-27', '2026-12-26'] }

const RSS = `### 某开源数据库发布新版本

新版本把启动时间缩短了一半，会话用 <session id> 标记，日志里会出现 <script>alert(1)</script> 这样的字样。

[原文](https://example.com/db) · [脚本链接](javascript:alert(1)) · [明文链接](http://example.com/plain)

![架构示意图](https://images.example.com/arch.png)

::: note
这种写法本站不认识，应当原样显示。
:::

一个拆不开的长串：${'x7Qz'.repeat(20)}

### 其他值得看

- [一篇讲缓存失效的长文](https://example.com/cache)
- 某编辑器新增了中文分词
`

const GITHUB = `### example/terminal-notes

在终端里记笔记的小工具。

| 项目 | 语言 | 今日星标 |
| --- | --- | ---: |
| example/terminal-notes | Rust | 321 |

| 项目 | 语言 | 许可证 | 今日星标 | 总星标 | 适合谁 |
| --- | --- | --- | ---: | ---: | --- |
| example/terminal-notes | Rust | MIT | 321 | 4567 | 习惯在命令行里干活的人 |
`

const HACKERNEWS = `### 自己搭一个家用备份

120 分 · 45 条评论

**内容总结**：作者用两块旧硬盘做每日备份。

**讨论总结**：多数人提醒要定期试着恢复一次。

[原文](https://example.com/backup) · [讨论页](https://news.ycombinator.com/item?id=1)

### 一个只用纯文本的待办方法

80 分 · 12 条评论

**内容总结**：每天一个文件，做完就划掉。

[原文](https://example.com/todo) · [讨论页](https://news.ycombinator.com/item?id=2)
`

const INSIGHTS = `今天的几条都在说同一件事：**先把恢复和回退想清楚**，再谈速度。
`

export const DAYS: Record<string, unknown> = {
  '2026-12-27': {
    version: 1,
    date: '2026-12-27',
    publishedAt: '2026-12-27T08:05:00+08:00',
    sections: { rss: RSS, github: GITHUB, hackernews: HACKERNEWS, insights: INSIGHTS },
  },
  '2026-12-26': {
    version: 1,
    date: '2026-12-26',
    publishedAt: '2026-12-26T08:05:00+08:00',
    sections: {
      rss: '### 某浏览器更新了标签页分组\n\n分组现在可以跨窗口拖动。\n',
      github: '### example/dotfiles\n\n一套开箱即用的配置。\n',
      insights: '小工具的更新往往比大版本更实用。\n',
    },
  },
}
