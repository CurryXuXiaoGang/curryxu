import { describe, expect, it } from 'vitest'
import { LegalService, type LegalDocumentType } from '../../src/legal/legal.service'

// 断言里的字符串照抄 specs/legal-documents/spec.md，改条款措辞时两边一起改
const service = new LegalService()
type Language = 'zh' | 'en'
const LANGUAGES = ['zh', 'en'] as const
const html = (type: LegalDocumentType, language: Language) =>
  service.getDocument(type, language).html
const all = (language: Language) => [html('terms', language), html('privacy', language)]

const plain = (source: string) => source.replace(/<[^>]*>/g, '')
const paragraphs = (source: string) =>
  [...source.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => plain(m[1]))

function only<T>(found: T[], what: string): T {
  if (found.length !== 1) throw new Error(`${what}：应当恰好 1 处，实际 ${found.length} 处`)
  return found[0]
}

const paragraph = (source: string, marker: string) =>
  only(
    paragraphs(source).filter((p) => p.includes(marker)),
    marker,
  )

// 从以 heading 开头的一级标题到下一个一级标题
const section = (source: string, heading: string) =>
  only(
    source.split('<h1>').filter((part) => part.startsWith(heading)),
    heading,
  )

// 表头第一格为 header 的那张表的数据行，每行是单元格文字
function table(source: string, header: string): string[][] {
  const found = only(
    [...source.matchAll(/<table>([\s\S]*?)<\/table>/g)]
      .map((m) => m[1])
      .filter((body) => body.includes(`<tr><th>${header}</th>`)),
    header,
  )
  return [...found.matchAll(/<tr>([\s\S]*?)<\/tr>/g)]
    .map((m) => [...m[1].matchAll(/<td>([\s\S]*?)<\/td>/g)].map((c) => plain(c[1]).trim()))
    .filter((cells) => cells.length > 0)
}

const row = (rows: string[][], firstCell: string) =>
  only(
    rows.filter((cells) => cells[0].startsWith(firstCell)),
    firstCell,
  ).join('｜')

const recipients = (language: Language) =>
  table(html('privacy', language), language === 'zh' ? '接收方' : 'Recipient')
const retention = (language: Language) =>
  table(html('privacy', language), language === 'zh' ? '数据' : 'Data')
const cookies = (language: Language) =>
  table(html('privacy', language), language === 'zh' ? '名称' : 'Name')

// 两份文件里讲注销账号的那一段。必须在这一段里找，别处的同样字句不算数
const deletionClauses = (language: Language) =>
  language === 'zh'
    ? [
        paragraph(html('privacy', 'zh'), '（四）注销账号'),
        paragraph(html('terms', 'zh'), '（二）您可随时在 curryxu.com'),
      ]
    : [
        paragraph(html('privacy', 'en'), '(4) Deleting your account'),
        paragraph(html('terms', 'en'), '(2) You may delete your account'),
      ]

function contains(source: string, expected: string[]) {
  for (const text of expected) expect(source).toContain(text)
}

function lacks(source: string, forbidden: string[]) {
  const haystack = source.toLowerCase()
  for (const text of forbidden) expect(haystack).not.toContain(text.toLowerCase())
}

describe('载明运营者与产品名：载明主体与产品', () => {
  it.each([
    ['zh', ['徐小刚', 'support@curryxu.com', 'curryxu.com', '我的秘书', '博客']],
    ['en', ['Xiaogang Xu', 'support@curryxu.com', 'curryxu.com', 'mysecretary', 'blog']],
  ] as const)('%s', (language, expected) => {
    for (const doc of all(language)) contains(doc, [...expected])
  })
})

describe('载明运营者与产品名：不出现旧称呼和占位信息', () => {
  it.each(LANGUAGES)('%s', (language) => {
    for (const doc of all(language)) {
      lacks(doc, ['智能日程助手', '工作室', '统一社会信用代码', '400-000-0000'])
      lacks(doc, ['Smart Schedule Assistant', 'Studio'])
    }
  })
})

describe('载明接收方与所在地：接收方表完整', () => {
  it.each([
    [
      'zh',
      [
        '亚马逊云科技',
        '腾讯',
        'DeepSeek',
        '飞书',
        'Tavily',
        '支付宝',
        'Apple',
        'GitHub',
        '网易',
        '印象笔记',
        '外部服务',
      ],
    ],
    [
      'en',
      [
        'Amazon Web Services',
        'Tencent',
        'DeepSeek',
        'Feishu',
        'Tavily',
        'Alipay',
        'Apple',
        'GitHub',
        'NetEase',
        'Yinxiang Biji',
        'External services',
      ],
    ],
  ] as const)('十一个接收方各占一行且四格非空：%s', (language, names) => {
    const rows = recipients(language)
    expect(rows).toHaveLength(names.length)
    for (const name of names) row(rows, name)
    for (const cells of rows) {
      expect(cells).toHaveLength(4)
      expect(cells.filter((cell) => cell === '')).toEqual([])
    }
  })

  it.each([
    ['zh', '中国境内', '存储地点', '新加坡'],
    ['en', 'mainland China', 'Storage location', 'Singapore'],
  ] as const)('DeepSeek 行的所在地，数据存储在新加坡：%s', (language, place, storage, city) => {
    const deepseek = only(
      recipients(language).filter((cells) => cells[0].startsWith('DeepSeek')),
      'DeepSeek',
    )
    expect(deepseek[3]).toContain(place)
    expect(paragraph(html('privacy', language), storage)).toContain(city)
  })

  it.each([
    ['zh', '腾讯', '中国境内'],
    ['en', 'Tencent', 'mainland China'],
  ] as const)('接收方表完整：腾讯行的所在地：%s', (language, name, place) => {
    const tencent = only(
      recipients(language).filter((cells) => cells[0].startsWith(name)),
      name,
    )
    // 英文所在地在格首，首字母大写
    expect(tencent[3].toLowerCase()).toContain(place.toLowerCase())
  })

  it('英文飞书行含公司全称', () => {
    expect(row(recipients('en'), 'Feishu')).toContain('Beijing Feishu Technology Co., Ltd.')
  })
})

describe('载明接收方与所在地：Tavily 的说明完整', () => {
  it.each(LANGUAGES)('公司名、政策链接和邮箱：%s', (language) => {
    contains(html('privacy', language), [
      'AlphaAI Technologies Inc.',
      'https://tavily.com/privacy',
      'support@tavily.com',
    ])
  })

  it.each([
    ['zh', ['可能保存并用于改进其服务', '保存期限以对方隐私政策为准', '隐私咨询请发邮件到']],
    [
      'en',
      [
        'may retain and use them to improve its services',
        "governed by Tavily's privacy policy",
        'privacy inquiries',
      ],
    ],
  ] as const)('保存与咨询：%s', (language, expected) => {
    contains(html('privacy', language), [...expected])
  })
})

describe('载明接收方与所在地：发送内容里的界面语言和构建信息', () => {
  // 只断言“界面语言”挡不住漏改：旧的 DeepSeek 行里已经有“日期和界面语言”
  it.each([
    ['zh', '当前日期时间、界面语言', '（一）提供服务', '程序文件的名称和构建编号'],
    [
      'en',
      'current date and time, interface language',
      '(1) Providing the service',
      'names and build identifiers of the program files',
    ],
  ] as const)('%s', (language, sent, purpose, published) => {
    expect(row(recipients(language), 'DeepSeek')).toContain(sent)
    expect(paragraph(html('privacy', language), purpose)).toContain(sent)
    expect(row(recipients(language), 'GitHub')).toContain(published)
  })
})

describe('保留日历语音和反馈的披露', () => {
  it.each([
    ['zh', ['不会把日历内容上传到服务器', 'Amazon Transcribe', '不保存录音', '匿名公开到 GitHub']],
    [
      'en',
      [
        'does not upload calendar content',
        'Amazon Transcribe',
        'do not store recordings',
        'anonymously published on GitHub',
      ],
    ],
  ] as const)('隐私政策含三项说明：%s', (language, expected) => {
    contains(html('privacy', language), [...expected])
  })

  it.each([
    ['zh', ['由键盘或系统厂商按其隐私政策处理，不经过我们']],
    ['en', ['keyboard or system vendor', 'does not go through us']],
  ] as const)('键盘听写由厂商处理：%s', (language, expected) => {
    contains(html('privacy', language), [...expected])
  })

  it.each([
    ['zh', ['随时在系统设置里关闭麦克风权限（网页版是在浏览器设置里），关闭后不影响文字聊天']],
    [
      'en',
      [
        'turn off microphone permission',
        'in your browser settings for the web version',
        'does not affect text chat',
      ],
    ],
  ] as const)('麦克风权限可关闭：%s', (language, expected) => {
    contains(html('privacy', language), [...expected])
  })

  it.each([
    ['zh', '即视为您同意其内容被匿名公开'],
    ['en', 'consent to its anonymous publication'],
  ] as const)('协议含公开同意：%s', (language, expected) => {
    expect(html('terms', language)).toContain(expected)
  })
})

describe('保留支付年龄权利和法律适用：条款存在', () => {
  it.each([
    ['zh', ['两个月内', '16周岁', '中华人民共和国法律', 'Apple']],
    ['en', ['within two months', '16 years', "laws of the People's Republic of China", 'Apple']],
  ] as const)('协议：%s', (language, expected) => {
    contains(html('terms', language), [...expected])
  })

  it.each([
    ['zh', '（五）退款：', ['两个月内', '尚未被消耗']],
    ['en', '(5) Refunds:', ['within two months', 'none of the points', 'have been consumed']],
  ] as const)('两个月内未消耗的订单可退款：%s', (language, marker, expected) => {
    contains(paragraph(html('terms', language), marker), [...expected])
  })

  it.each([
    ['zh', '中华人民共和国法律', ['不剥夺您所在地法律赋予您且不可放弃的消费者权利']],
    [
      'en',
      "laws of the People's Republic of China",
      ['does not deprive you of any consumer protection rights', 'cannot be waived'],
    ],
  ] as const)('不剥夺所在地不可放弃的消费者权利：%s', (language, marker, expected) => {
    contains(paragraph(html('terms', language), marker), [...expected])
  })

  it.each([
    [
      'zh',
      '五、',
      [
        ['（一）查询和复制：', '查询并取得'],
        ['（二）更正：', '要求更正'],
        ['（三）删除：', '要求我们删除'],
        ['（四）导出：', '常用的电子格式'],
        ['（五）撤回同意：', '随时撤回'],
        ['（六）反对或限制处理：', '提出反对'],
        ['（七）投诉：', '数据保护机构投诉'],
        ['（九）其他请求：', '30天内'],
      ],
    ],
    [
      'en',
      'Section 5 ',
      [
        ['(1) Access and copy:', 'obtain a copy'],
        ['(2) Correction:', 'correct or complete'],
        ['(3) Deletion:', 'delete your personal information'],
        ['(4) Export:', 'commonly used electronic format'],
        ['(5) Withdrawing consent:', 'withdraw your consent'],
        ['(6) Objection or restriction:', 'object to processing'],
        ['(7) Complaints:', 'lodge a complaint'],
        ['(9) Other requests:', 'within 30 days'],
      ],
    ],
  ] as const)('隐私政策的七项权利和答复时限：%s', (language, heading, items) => {
    const rights = paragraphs(section(html('privacy', language), heading))
    for (const [marker, expected] of items) {
      const item = only(
        rights.filter((p) => p.startsWith(marker)),
        marker,
      )
      expect(item).toContain(expected)
    }
  })
})

describe('保留支付年龄权利和法律适用：未满年龄的处理', () => {
  it.each([
    ['terms', 'zh', '停止向其提供服务并删除其个人信息'],
    ['privacy', 'zh', '停止提供服务并删除相关数据'],
    ['terms', 'en', 'delete their personal information'],
    ['privacy', 'en', 'delete the related data'],
  ] as const)('%s.%s', (type, language, expected) => {
    expect(html(type, language)).toContain(expected)
  })
})

describe('保留支付年龄权利和法律适用：自助清除习惯文字', () => {
  it.each([
    ['zh', '五、', '查看并清除助手记住的习惯文字'],
    ['en', 'Section 5 ', 'view and clear the habits the assistant remembers'],
  ] as const)('%s', (language, heading, expected) => {
    expect(section(html('privacy', language), heading)).toContain(expected)
  })
})

describe('保留支付年龄权利和法律适用：不含错误的管辖和时限', () => {
  it.each(LANGUAGES)('%s', (language) => {
    for (const doc of all(language)) {
      lacks(doc, ['被告住所地', '15 个工作日', '15个工作日', '十四周岁', 'under 14'])
    }
  })
})

describe('载明不出售和不跟踪', () => {
  it.each([
    ['zh', ['我们不出售您的个人信息', '不含广告和第三方统计 SDK', '不做跨应用跟踪']],
    [
      'en',
      [
        'We do not sell your personal information',
        'no advertising or third-party analytics SDKs',
        'does not track you across other apps',
      ],
    ],
  ] as const)('三项声明：%s', (language, expected) => {
    contains(html('privacy', language), [...expected])
  })

  it.each([
    ['zh', '地区说明', '不为跨情境广告“共享”您的个人信息'],
    ['en', 'Regional notes', 'for cross-context advertising'],
  ] as const)('地区说明不相矛盾：%s', (language, marker, expected) => {
    expect(paragraph(html('privacy', language), marker)).toContain(expected)
  })
})

describe('载明点数退款和支付渠道：赠送点数和支付渠道', () => {
  it.each([
    ['zh', ['不可退款，也不计入可退款金额', '可用的支付渠道和价格以 App 或网页版的充值页展示为准']],
    [
      'en',
      [
        'not refundable and do not count toward the refundable amount',
        'as shown on the top-up page in the app or the web version',
      ],
    ],
  ] as const)('%s', (language, expected) => {
    contains(html('terms', language), [...expected])
  })
})

describe('载明点数退款和支付渠道：到账时间不承诺天数', () => {
  it.each([
    ['zh', '（五）退款：', '到账时间取决于支付渠道'],
    ['en', '(5) Refunds:', 'depends on how quickly the payment channel processes it'],
  ] as const)('%s', (language, marker, expected) => {
    const clause = paragraph(html('terms', language), marker)
    expect(clause).toContain(expected)
    lacks(clause, ['个工作日', '天内到账', 'business days', 'working days'])
  })
})

describe('载明公开 Issue 里的标识：保存期限表和接收方表', () => {
  it.each([
    ['zh', '已公开到 GitHub', ['用户编号', '不含'], '反馈编号'],
    [
      'en',
      'Feedback and error issues already published on GitHub',
      ['no email, nickname, or user ID'],
      'feedback number',
    ],
  ] as const)('%s', (language, issueRow, expected, feedbackNumber) => {
    const github = row(recipients(language), 'GitHub')
    contains(row(retention(language), issueRow), [...expected])
    contains(github, [...expected, feedbackNumber])
  })
})

describe('载明公开 Issue 里的标识：不含旧的例外说法', () => {
  it.each(LANGUAGES)('%s', (language) => {
    lacks(html('privacy', language), ['可能带内部用户编号', 'may carry your internal user ID'])
  })
})

describe('载明当前版本的主要变化', () => {
  const update = (type: LegalDocumentType, language: Language) =>
    paragraph(
      html(type, language),
      language === 'zh' ? '本次更新（' : 'Main changes in this update',
    )

  it.each(['privacy', 'terms'] as const)('版本号：%s', (type) => {
    expect(update(type, 'zh')).toContain('本次更新（V3.14）的主要变化')
    expect(update(type, 'en')).toContain('Main changes in this update (V3.14)')
  })

  it('隐私政策的主要变化', () => {
    contains(update('privacy', 'zh'), [
      '博客将能关注作者',
      '保存您关注了谁和时间',
      '这个功能开放之前，不收集这些信息',
      '总阅读量也公开',
      '数据库备份中再保留约10天',
    ])
    contains(update('privacy', 'en'), [
      'able to follow authors on the blog',
      'store whom you follow and when',
      'Until this feature opens, none of this information is collected',
      'total number of views across their public posts is public',
      'database backups for about another 10 days',
    ])
  })

  it('用户协议的主要变化', () => {
    contains(update('terms', 'zh'), ['博客将能关注作者', '备份中再保留约10天'])
    contains(update('terms', 'en'), [
      'able to follow authors on the blog',
      'backups for about another 10 days',
    ])
  })
})

const accessLogItem = (language: Language) =>
  paragraph(
    html('privacy', language),
    language === 'zh' ? '（八）日志和网络信息' : '(8) Logs and network information',
  )

describe('载明访问日志记录网址：日志项写网址', () => {
  it.each([
    ['zh', ['请求时间和网址', '访问日志保留30天']],
    ['en', ['request time and web address', 'access logs for 30 days']],
  ] as const)('%s', (language, expected) => {
    contains(accessLogItem(language), [...expected])
  })
})

describe('载明访问日志记录网址：不再写路径', () => {
  it.each([
    ['zh', '请求时间和路径'],
    ['en', 'request time and path'],
  ] as const)('%s', (language, forbidden) => {
    lacks(accessLogItem(language), [forbidden])
  })
})

describe('载明账号通用和登录数据：账号说明', () => {
  it.each([
    ['zh', ['三个站通用', '登录数据由 curryxu.com 保存']],
    ['en', ['works on all three sites', 'kept by curryxu.com']],
  ] as const)('四份正文：%s', (language, expected) => {
    for (const doc of all(language)) contains(doc, [...expected])
  })

  it.each([
    [
      'zh',
      '（一）账号和登录信息',
      ['邮箱地址', '处理后的摘要', '昵称', '协议版本和同意时间', '登录会话记录'],
    ],
    [
      'en',
      '(1) Account and login information',
      [
        'email address',
        'salted hash digest',
        'nickname',
        'the version of these documents you agreed to and when',
        'login session records',
      ],
    ],
  ] as const)('隐私政策列出登录数据：%s', (language, marker, expected) => {
    const list = paragraph(html('privacy', language), marker)
    contains(list, [...expected])
    lacks(list, ['年龄', '出生日期', '证件号码', 'date of birth', 'identity document'])
    expect(list).not.toMatch(/\bage\b/i)
  })
})

describe('载明账号通用和登录数据：不声称收集没有收集的账号信息', () => {
  it.each([
    [
      'zh',
      '一、',
      '我们不收集您的年龄、出生日期、证件号码',
      /收集/,
      /年龄|出生日期|证件号码/,
      /不收集/,
    ],
    [
      'en',
      'Section 1 ',
      'We do not collect your age, date of birth, identity document number',
      /\bcollect/i,
      /(?<!years of )\bage\b|date of birth|identity document/i,
      /do not collect/i,
    ],
  ] as const)('%s', (language, heading, statement, collect, subject, negation) => {
    const doc = html('privacy', language)
    expect(section(doc, heading)).toContain(statement)
    // 任何一句同时提到收集和这几项信息，都必须是否定句
    const claims = paragraphs(doc)
      .flatMap((p) => p.split(/。|(?<=\.)\s/))
      .filter((s) => collect.test(s) && subject.test(s) && !negation.test(s))
    expect(claims).toEqual([])
  })
})

describe('载明两个登录 Cookie：Cookie 表完整', () => {
  it.each([
    [
      'zh',
      'curryxu.com 及其子域名，即 curryxu.com、mysecretary.curryxu.com 和 blog.curryxu.com 三个站',
      '15分钟',
      ['400天', '30天'],
    ],
    [
      'en',
      'curryxu.com and its subdomains, that is, the three sites curryxu.com, mysecretary.curryxu.com, and blog.curryxu.com',
      '15 minutes',
      ['400 days', '30 days'],
    ],
  ] as const)('%s', (language, sites, access, refresh) => {
    const rows = cookies(language)
    expect(rows).toHaveLength(2)
    for (const cells of rows) {
      expect(cells).toHaveLength(4)
      expect(cells.filter((cell) => cell === '')).toEqual([])
    }
    const accessRow = only(
      rows.filter((cells) => cells[0] === 'cx_access'),
      'cx_access',
    )
    expect(accessRow[2]).toBe(sites)
    expect(accessRow[3]).toBe(access)
    contains(row(rows, 'cx_refresh'), [...refresh])
  })
})

describe('载明两个登录 Cookie：Cookie 里的内容和接收时机', () => {
  it.each([
    [
      'zh',
      '您选过的界面语言和它的更新计数',
      ['查询是否已登录', '保存界面语言'],
      '（二）登录用的 Cookie',
      '让三个站认出您的账号和您选的语言',
    ],
    [
      'en',
      'the interface language you chose and its update counter',
      ['check whether you are logged in', 'save your interface language'],
      '(2) Login cookies',
      'recognize your account and the language you chose',
    ],
  ] as const)('%s', (language, access, refresh, marker, intro) => {
    expect(row(cookies(language), 'cx_access')).toContain(access)
    contains(row(cookies(language), 'cx_refresh'), [...refresh])
    expect(paragraph(html('privacy', language), marker)).toContain(intro)
  })
})

describe('载明注销与保存期限：注销说明', () => {
  it.each([
    ['zh', ['立即停用', '三个站的个人数据', '重试到成功', '带有您的用户编号']],
    ['en', ['stops working immediately', 'all three sites', 'with your user ID']],
  ] as const)('%s', (language, expected) => {
    const cleared =
      language === 'zh'
        ? /我的秘书(和博客)?的数据.*收到通知后清除/
        : /mysecretary.*data.*is cleared when (it|each) receives/
    for (const clause of deletionClauses(language)) expect(clause).toMatch(cleared)
    const retried = language === 'zh' ? /重试到成功/ : /retried until (it succeeds|they succeed)/
    for (const clause of deletionClauses(language)) expect(clause).toMatch(retried)
    for (const clause of deletionClauses(language)) contains(clause, [...expected])
  })

  it.each([
    ['zh', '匿名保留'],
    ['en', 'kept anonymously'],
  ] as const)('不含匿名保留的说法：%s', (language, forbidden) => {
    for (const doc of all(language)) lacks(doc, [forbidden])
  })

  // 两份中文文件措辞不同：隐私政策写“再留”，协议写“再保留”
  it.each([
    ['zh', ['备份可能再留约10天', '备份可能再保留约10天']],
    [
      'en',
      [
        'backups may keep deleted data for about another 10 days',
        'backups may keep deleted data for about another 10 days',
      ],
    ],
  ] as const)('备份里再保留约 10 天：%s', (language, [privacy, terms]) => {
    const [privacyClause, termsClause] = deletionClauses(language)
    expect(privacyClause).toContain(privacy)
    expect(termsClause).toContain(terms)
  })
})

describe('载明注销与保存期限：注销通知里的用户编号', () => {
  it.each([
    ['zh', '用户编号会保留到通知都送达，每一条送达后立即删除', '注销通知记录（只含用户编号）'],
    [
      'en',
      'your user ID is kept until every notice is delivered',
      'Account deletion notice record (user ID only)',
    ],
  ] as const)('%s', (language, statement, record) => {
    for (const clause of deletionClauses(language)) expect(clause).toContain(statement)
    row(retention(language), record)
  })
})

describe('载明注销与保存期限：注销后保留的设置', () => {
  it.each([
    ['zh', '和您的用户编号一起保留', '不含身份信息的记录'],
    ['en', 'together with your user ID', 'record that contains no identity information'],
  ] as const)('%s', (language, expected, forbidden) => {
    for (const clause of deletionClauses(language)) expect(clause).toContain(expected)
    for (const doc of all(language)) lacks(doc, [forbidden])
  })
})

describe('载明注销与保存期限：日志和操作记录里的用户编号', () => {
  it.each([
    [
      'zh',
      ['服务日志里的用户编号随日志保留14天', '操作记录里可能留有的用户编号'],
      '服务日志',
      '部分记录带您的用户编号',
    ],
    [
      'en',
      ['user ID in service logs is kept with the logs for 14 days', 'activity records'],
      'Service logs',
      'some entries carry your user ID',
    ],
  ] as const)('%s', (language, expected, logRow, marked) => {
    contains(deletionClauses(language)[0], [...expected])
    expect(row(retention(language), logRow)).toContain(marked)
  })
})

describe('载明注销与保存期限：会话、发信记录、每日卡片和排期记录', () => {
  it.each([
    [
      'zh',
      [
        ['登录会话记录', '失效后在每天一次的清理中删除'],
        ['发送验证码邮件的时间记录', '发送验证码邮件的时间记录'],
        ['聊天消息', '夜间排期运行记录'],
        ['自建插件和市场插件的记录和每日卡片内容', '每日卡片内容：保存到您卸载或删除插件'],
      ],
    ],
    [
      'en',
      [
        ['Login session records', 'removed by a daily cleanup'],
        ['Records of when verification emails were sent', 'when verification emails were sent'],
        ['Chat messages', 'nightly scheduling run records'],
        [
          'Records and daily card content of self-built plugins and market plugins',
          'daily card content: kept until you uninstall or delete the plugin',
        ],
      ],
    ],
  ] as const)('%s', (language, expected) => {
    for (const [name, text] of expected) {
      expect(row(retention(language), name)).toContain(text)
    }
  })
})

describe('载明注销与保存期限：保存期限数字', () => {
  // 按“期限”那一格的开头比对：备份那格后面还有一处 7 天，不能让它顶替
  it.each([
    [
      'zh',
      [
        ['服务日志', /^14天$/],
        ['负载均衡器访问日志', /^30天$/],
        ['数据库备份', /^每天一份，保留7天/],
        ['注册和重置密码的验证码', /^超过24小时后/],
      ],
    ],
    [
      'en',
      [
        ['Service logs', /^14 days$/],
        ['Load balancer access logs', /^30 days$/],
        ['Database backups', /^One a day, kept for 7 days/],
        ['Verification codes', /more than 24 hours old$/],
      ],
    ],
  ] as const)('%s', (language, expected) => {
    for (const [name, period] of expected) {
      const cells = only(
        retention(language).filter((c) => c[0].startsWith(name)),
        name,
      )
      expect(cells[1]).toMatch(period)
    }
  })
})

// 表格之外，第一条（八）的正文段落也写了这两个数字，改一处漏一处要能发现
describe('载明注销与保存期限：正文段落的日志保存期限', () => {
  it.each([
    ['zh', '（八）日志和网络信息', ['服务日志保留14天', '访问日志保留30天']],
    [
      'en',
      '(8) Logs and network information',
      ['Service logs are kept for 14 days and access logs for 30 days.'],
    ],
  ] as const)('%s', (language, marker, expected) => {
    contains(paragraph(html('privacy', language), marker), [...expected])
  })
})

describe('载明飞书笔记的数据：五项说明齐全', () => {
  it.each([
    [
      'zh',
      ['加密后的飞书访问令牌和刷新令牌', '您自己飞书', '前200字', '断开飞书连接时', '不会删除它'],
    ],
    [
      'en',
      [
        'access token and refresh token in encrypted form',
        'your own Feishu',
        'first 200 characters',
        'When you disconnect Feishu',
      ],
    ],
  ] as const)('%s', (language, expected) => {
    contains(html('privacy', language), [...expected])
  })
})

describe('载明飞书笔记的数据：不声称断开即撤销授权', () => {
  it.each([
    ['zh', '断开飞书连接时', '断开不会通知飞书撤销授权'],
    ['en', 'When you disconnect Feishu', 'does not tell Feishu to revoke the permission'],
  ] as const)('%s', (language, marker, expected) => {
    expect(paragraph(html('privacy', language), marker)).toContain(expected)
  })
})

describe('载明插件记录与健康信息：自建插件与健康信息', () => {
  it.each([
    [
      'zh',
      ['热量、睡眠、体重、身体状况', '记下的内容和练习计划由您决定', '最多50条记录'],
      '单独同意',
    ],
    [
      'en',
      [
        'calories, sleep, weight, or physical condition',
        'what your practice plans say',
        'up to 50 records',
      ],
      'separately consent',
    ],
  ] as const)('%s', (language, expected, consent) => {
    contains(html('privacy', language), [...expected])
    expect(html('terms', language)).toContain(consent)
  })
})

describe('载明插件记录与健康信息：聊天和试写时发送的内容', () => {
  it.each([
    ['zh', ['开始练习时说的话和本事说明会随每次聊天发送给 DeepSeek', '试写结果我们的服务器不保存']],
    [
      'en',
      [
        'the phrase that starts a practice plan',
        'sent to DeepSeek with every chat message',
        'the trial result is not stored on our servers',
      ],
    ],
  ] as const)('%s', (language, expected) => {
    contains(html('privacy', language), [...expected])
  })
})

describe('载明插件记录与健康信息：卸载后保留的部分', () => {
  it.each([
    [
      'zh',
      ['4. 自建插件', '卸载自建插件时删除它的记录和每日卡片，插件本身的定义保留'],
      ['2. 目标计划类插件', '卸载或删除插件后仍然保留'],
    ],
    [
      'en',
      ['4. Self-built plugins', 'keeps the plugin definition'],
      ['2. Goal-plan plugins', 'remain after you uninstall or delete the plugin'],
    ],
  ] as const)('%s', (language, selfBuilt, goalPlan) => {
    for (const [marker, expected] of [selfBuilt, goalPlan]) {
      expect(paragraph(html('privacy', language), marker)).toContain(expected)
    }
  })
})

// 博客部分是相邻的两段：以（十一）开头的那段和它后面讲访问日志的那段
const blogPart = (language: Language) => {
  const list = paragraphs(html('privacy', language))
  const heading = language === 'zh' ? '（十一）博客' : '(11) Blog'
  const first = only(
    list.filter((p) => p.startsWith(heading)),
    heading,
  )
  const at = list.indexOf(first)
  return `${first}\n${list[at + 1]}`
}

const blogCookie = (language: Language) =>
  paragraph(
    html('privacy', language),
    language === 'zh' ? '博客支持切换中英文后' : 'Once the blog can be switched',
  )

describe('载明博客的数据处理：博客说明', () => {
  it.each([
    [
      'zh',
      ['阅读博客不需要登录', '写文章需要登录', '还没开放的功能不收集对应的信息'],
      '博客目前不收集个人数据',
    ],
    [
      'en',
      [
        'you do not need to log in to read the blog',
        'require you to log in',
        'does not collect the information described for it',
      ],
      'blog currently collects no personal data',
    ],
  ] as const)('%s', (language, expected, forbidden) => {
    contains(blogPart(language), [...expected])
    lacks(html('privacy', language), [forbidden])
  })
})

describe('载明博客的数据处理：不隐瞒访问日志和 Cookie', () => {
  it.each([
    ['zh', ['访问日志仍会记录', '浏览器会把 cx_access 一并发给博客']],
    ['en', ['access logs described in item (8) are still recorded', 'sends cx_access to the blog']],
  ] as const)('%s', (language, expected) => {
    contains(blogPart(language), [...expected])
  })
})

describe('载明博客的数据处理：写作后台读取登录标记', () => {
  it.each([
    [
      'zh',
      [
        '博客的服务器生成文章页面时不读取它',
        '用来认出您的账号',
        '打开写作页面或在那里操作时，博客也会读取它',
        '确认您能不能写作',
        '博客不保存它',
      ],
    ],
    [
      'en',
      [
        "does not read it when producing a post's page",
        'to recognize your account',
        'When you open the writing pages',
        'check whether you can write',
        'The blog does not store it',
      ],
    ],
  ] as const)('%s', (language, expected) => {
    contains(blogPart(language), [...expected])
  })
})

describe('载明博客的数据处理：询问登录状态和语言', () => {
  it.each([
    [
      'zh',
      [
        '您是否已登录、账号里选的是哪种语言',
        '博客的页面不保存答复里的「是否已登录」，也不把它发给博客的服务器',
      ],
    ],
    [
      'en',
      [
        'whether you are logged in and which language your account has chosen',
        "The blog's pages do not store the part of the answer that says whether you are logged in, and do not send it to the blog's server",
      ],
    ],
  ] as const)('%s', (language, expected) => {
    contains(blogPart(language), [...expected])
  })
})

describe('载明博客的数据处理：Cookie 里的标记', () => {
  it.each([
    ['zh', '没有标记的，是您在博客点选的语言', '从标记能看出您登录过账号'],
    [
      'en',
      'without a marker, it is the language you picked on the blog',
      'a marker shows that you have logged in to an account',
    ],
  ] as const)('%s', (language, unmarked, revealed) => {
    expect(blogCookie(language)).toContain(unmarked)
    expect(blogPart(language)).toContain(revealed)
  })
})

describe('载明博客的数据处理：语言 Cookie', () => {
  it.each([
    [
      'zh',
      [
        'blog_lang',
        '不用于登录',
        '只发给 blog.curryxu.com',
        '网页脚本可以读写',
        '关掉浏览器时它会被删除',
      ],
    ],
    [
      'en',
      [
        'blog_lang',
        'not for logging in',
        'sent only to blog.curryxu.com',
        'read and written by page scripts',
        'deleted when you close your browser',
      ],
    ],
  ] as const)('%s', (language, expected) => {
    contains(blogCookie(language), [...expected])
  })
})

// 第（十一）项里讲搜索的那段
const blogSearch = (language: Language) =>
  paragraph(
    html('privacy', language),
    language === 'zh' ? '和访问其他网站一样' : 'As with any website',
  )

describe('载明博客的数据处理：搜索的词怎样记录', () => {
  it.each([
    [
      'zh',
      [
        '您搜索时输入的词会出现在网址里',
        '和您的 IP 地址一起记在访问日志里，保留30天',
        '博客的服务日志和数据库不记录您搜索的词',
      ],
    ],
    [
      'en',
      [
        'the words you search for appear in the web address',
        'together with your IP address, in the access logs, which are kept for 30 days',
        "the blog's service logs and database do not record the words you search for",
      ],
    ],
  ] as const)('%s', (language, expected) => {
    contains(blogSearch(language), [...expected])
  })
})

describe('载明博客的数据处理：从搜索结果页登录', () => {
  it.each([
    ['zh', ['您在搜索结果页点「登录」时', '只用来在登录后回到搜索结果页']],
    [
      'en',
      [
        'If you select "Sign in" on the search results page',
        'only so that you can return to the search results after logging in',
      ],
    ],
  ] as const)('%s', (language, expected) => {
    contains(blogSearch(language), [...expected])
  })
})

const twoStep = (language: Language) =>
  paragraph(
    html('privacy', language),
    language === 'zh' ? '两步验证（自愿开启' : 'Two-step verification (optional',
  )

describe('载明两步验证的数据：保存的数据与用途', () => {
  it.each([
    [
      'zh',
      [
        '加密后的验证器密钥',
        '尚未确认的密钥的失效时间',
        '开启时间',
        '30秒时段',
        '输错验证码或恢复码的次数和开始计数的时间',
        '10个恢复码的摘要和各自的使用时间',
        '账号编号、创建和更新时间',
        '该会话通过两步验证的时间',
        '登录时核对身份',
      ],
    ],
    [
      'en',
      [
        'authenticator secret, encrypted',
        'not yet confirmed',
        'time you turned it on',
        '30-second period',
        'when that count started',
        'digests of 10 recovery codes and when each was used',
        'created and updated',
        'time that session passed two-step verification',
        'check your identity',
      ],
    ],
  ] as const)('%s', (language, expected) => {
    contains(twoStep(language), [...expected])
  })
})

describe('载明两步验证的数据：删除时机', () => {
  it.each([
    ['zh', '两步验证数据', ['关闭两步验证、注销账号', '超过24小时', '备份中再保留约10天']],
    [
      'en',
      'Two-step verification data',
      [
        'turn two-step verification off, delete your account',
        'more than 24 hours old',
        'about another 10 days',
      ],
    ],
  ] as const)('%s', (language, dataRow, expected) => {
    contains(row(retention(language), dataRow), [...expected])
  })
})

describe('载明两步验证的数据：保护办法与日志', () => {
  it.each([
    [
      'zh',
      '（五）安全措施',
      ['加密用的密钥不在数据库里', '恢复码只保存摘要'],
      ['事件名称和您的账号编号', '邮箱地址的摘要'],
    ],
    [
      'en',
      '(5) Security measures',
      ['key that is not in the database', 'only as digests'],
      ['event name and your account number', 'digest of your email address'],
    ],
  ] as const)('%s', (language, marker, protection, logs) => {
    contains(paragraph(html('privacy', language), marker), [...protection])
    contains(twoStep(language), [...logs])
  })
})

describe('载明两步验证的数据：Cookie、锁定计数和接收方', () => {
  it.each([
    [
      'zh',
      '（一）账号和登录信息',
      '亚马逊云科技',
      ['两步验证标记', '还包括验证码和恢复码', '两步验证数据'],
    ],
    [
      'en',
      '(1) Account and login information',
      'Amazon Web Services',
      [
        'two-step verification marker',
        'including wrong verification or recovery codes',
        'two-step verification data',
      ],
    ],
  ] as const)('%s', (language, account, aws, [marker, lockout, data]) => {
    expect(row(cookies(language), 'cx_access')).toContain(marker)
    expect(paragraph(html('privacy', language), account)).toContain(lockout)
    expect(row(recipients(language), aws)).toContain(data)
  })
})

describe('不声称没有的功能', () => {
  it('中文版不含', () => {
    for (const doc of all('zh')) {
      lacks(doc, ['年龄档位', '使用时长提醒', '连续使用限制', '内容审查', '电子发票'])
    }
  })

  it('英文版不含', () => {
    for (const doc of all('en')) {
      lacks(doc, ['age bracket', 'usage time reminders', 'invoice', 'content moderation'])
    }
  })

  it.each(LANGUAGES)('不含回复片段日志：%s', (language) => {
    lacks(html('privacy', language), [
      '最多40个字',
      '回复片段',
      'first 40 characters',
      'part of a reply',
    ])
  })
})

describe('载明客服来信的处理：收集、转发和保存期限', () => {
  it.each([
    [
      'zh',
      ['客服来信', '主题、正文和附件', '转发到我们的 QQ 邮箱', '收到后30天自动删除'],
      '客服来信在 QQ 邮箱里的副本',
      '处理完您的来信后 1 年内删除（包括已发送和已删除邮件夹）',
    ],
    [
      'en',
      [
        'Support emails',
        'subject, message body, and attachments',
        'forwarded to our QQ Mail inbox',
        'Deleted automatically 30 days after receipt',
      ],
      'Copies of support emails',
      'Deleted within 1 year after we finish handling your email (including the Sent and Deleted folders)',
    ],
  ] as const)('%s', (language, expected, copyRow, period) => {
    contains(html('privacy', language), [...expected])
    expect(row(retention(language), copyRow)).toContain(period)
  })

  it.each(LANGUAGES)('四份正文没有留着占位：%s', (language) => {
    for (const doc of all(language)) lacks(doc, ['待定', 'TO BE DECIDED'])
  })
})

describe('载明客服来信的处理：不发转发的信', () => {
  it.each([
    [
      'zh',
      '（十二）客服来信：',
      ['扫描未通过或没有结论', '的信不转发', '过大或无法原样转发的信，通常只向 QQ 邮箱发一封'],
    ],
    ['en', '(12) Support emails:', ['not forwarded', 'only a notice']],
  ] as const)('%s', (language, marker, expected) => {
    contains(paragraph(html('privacy', language), marker), [...expected])
  })
})

describe('载明客服来信的处理：例外、日志和取出的副本如实说明', () => {
  it.each([
    [
      'zh',
      '（十二）客服来信：',
      [
        '能识别出的退信和自动回复',
        '通常只向 QQ 邮箱发一封',
        '少数信因为发送失败或超过上限，可能既没有转发也没有通知，原信仍按 30 天保存',
        '看完即删除取出的副本',
        '原因代号、错误类型和运行信息，不含邮箱地址、主题和正文',
      ],
    ],
    [
      'en',
      '(12) Support emails:',
      [
        'bounces or automatic replies that we can identify',
        'usually only a notice',
        'because sending fails or a limit is exceeded, an email may be neither forwarded nor announced by a notice; the original is still kept for 30 days',
        'delete the retrieved copy after reading it',
        'a reason code, error types, and runtime information, not email addresses, subjects, or message bodies',
      ],
    ],
  ] as const)('%s', (language, marker, expected) => {
    contains(paragraph(html('privacy', language), marker), [...expected])
  })
})

describe('载明客服来信的处理：腾讯行和直接发到 QQ 邮箱的后续来信', () => {
  it.each([
    [
      'zh',
      '腾讯',
      '发件人名字和邮箱地址、发送时间、主题',
      '（一）存储地点：',
      '您直接回到该邮箱的后续来信',
      '客服来信在 QQ 邮箱里的副本',
      '含您直接回到该邮箱的后续来信',
    ],
    [
      'en',
      'Tencent',
      'The sender name and email address, time sent, subject',
      '(1) Storage location:',
      'any follow-up you send directly to that inbox',
      'Copies of support emails',
      'including follow-ups you send directly to that inbox',
    ],
  ] as const)('%s', (language, name, data, marker, stored, copyRow, kept) => {
    expect(row(recipients(language), name)).toContain(data)
    expect(paragraph(html('privacy', language), marker)).toContain(stored)
    expect(row(retention(language), copyRow)).toContain(kept)
  })
})

describe('载明客服来信的处理：注销账号与回信', () => {
  it.each([
    ['zh', '注销账号不会删除它们', '您会看到那个邮箱地址'],
    ['en', 'not deleted when you delete it', 'you will see that address'],
  ] as const)('%s', (language, kept, reply) => {
    for (const doc of all(language)) expect(doc).toContain(kept)
    expect(html('privacy', language)).toContain(reply)
  })
})

describe('载明客服来信的处理：邮件加密如实说明', () => {
  it.each([
    ['zh', '（二）跨境传输：', '电子邮件是例外'],
    ['en', '(2) International transfers:', 'email is the exception'],
  ] as const)('%s', (language, marker, expected) => {
    expect(paragraph(html('privacy', language), marker)).toContain(expected)
  })
})

const accountClause = (language: Language) =>
  paragraph(
    html('privacy', language),
    language === 'zh' ? '（一）账号和登录信息' : '(1) Account and login information',
  )

describe('载明昵称两处共用：两处修改', () => {
  it.each([
    ['zh', '（三）我的秘书的设置信息', ['与账号是同一个昵称', '账号页面', '改一处，另一处跟着变']],
    [
      'en',
      '(3) mysecretary settings',
      [
        'the same one as on your account',
        'account page',
        'changing it in one place changes the other',
      ],
    ],
  ] as const)('%s', (language, marker, expected) => {
    contains(paragraph(html('privacy', language), marker), [...expected])
  })
})

describe('载明昵称两处共用：修改次数与旧说法', () => {
  it.each([
    ['zh', '修改过的次数'],
    ['en', 'how many times it has been changed'],
  ] as const)('账号部分和 cx_access 行：%s', (language, expected) => {
    expect(accountClause(language)).toContain(expected)
    expect(row(cookies(language), 'cx_access')).toContain(expected)
  })

  it.each([
    ['zh', ['您注册时填写的昵称；', '它在我的秘书里的显示']],
    ['en', ['the nickname you enter when you register;']],
  ] as const)('不含旧说法：%s', (language, forbidden) => {
    lacks(html('privacy', language), [...forbidden])
  })
})

describe('载明设置两步验证时的输错次数：设置或使用两步验证', () => {
  it.each([
    ['zh', '设置或使用两步验证时', '开启两步验证的账号还包括'],
    ['en', 'when you set up or use two-step verification', 'if two-step verification is on'],
  ] as const)('%s', (language, expected, forbidden) => {
    expect(accountClause(language)).toContain(expected)
    lacks(html('privacy', language), [forbidden])
  })
})

type Locate = (language: Language) => string

const privacyItem =
  (zh: string, en: string): Locate =>
  (language) =>
    paragraph(html('privacy', language), language === 'zh' ? zh : en)
const recipientRow =
  (zh: string, en: string): Locate =>
  (language) =>
    row(recipients(language), language === 'zh' ? zh : en)
const retentionRow =
  (zh: string, en: string): Locate =>
  (language) =>
    row(retention(language), language === 'zh' ? zh : en)

const deviceStorage = privacyItem('手机 App 不使用 Cookie', 'The mobile app does not use cookies')
const logsAndLimits = privacyItem('（八）日志和网络信息', '(8) Logs and network information')
const usageIntro = privacyItem('（十四）使用记录', '(14) Usage records')
const usageOpening = privacyItem('1. 打开和浏览', '1. Opening and browsing')
const usageChat = privacyItem('2. 聊天', '2. Chat')
const usageTasks = privacyItem('3. 任务和日历', '3. Tasks and calendar')
const usagePlugins = privacyItem('4. 插件：', '4. Plugins:')
const usageTopUps = privacyItem('5. 充值、点数和反馈', '5. Top-ups, points, and feedback')
const usageClosing = privacyItem(
  '我们用密钥把您的用户编号',
  'we use a secret key to turn your user ID',
)
const notCollected = privacyItem('（十五）我们不收集', '(15) We do not collect')
const purposes = privacyItem('（三）安全、运维', '(3) Security, operations')
const legalBases = privacyItem('（四）法律依据', '(4) Legal bases')
const transfers = privacyItem('（二）跨境传输', '(2) International transfers')
const publication = privacyItem(
  '（二）博客上的评论和文章会公开',
  '(2) Comments and posts on the blog are public',
)
const selfService = privacyItem('（八）自助途径', '(8) Self-service')
const githubRow = recipientRow('GitHub', 'GitHub')
const awsRow = recipientRow('亚马逊云科技', 'Amazon Web Services')
const serviceLogRow = retentionRow('服务日志', 'Service logs')
const usageRow = retentionRow('使用记录（我的秘书）', 'Usage records (mysecretary)')

function bilingual(locate: Locate, zh: string[], en: string[]) {
  contains(locate('zh'), zh)
  contains(locate('en'), en)
}

describe('载明客户端错误信息：发送的内容和不含的内容', () => {
  it('日志和限流', () => {
    bilingual(
      logsAndLimits,
      [
        '没有登录时也一样',
        '错误类型、出错的代码位置',
        '程序文件的名称和构建编号',
        '不含错误提示的原文、您的内容和账号信息',
        '客户端错误信息同样可能被整理成公开 Issue',
      ],
      [
        'whether or not you are logged in',
        'the error type, the location in the code',
        'names and build identifiers',
        'does not include the text of the error message, your content, or your account information',
        'Client error information may also be turned into public issues',
      ],
    )
  })
})

describe('载明客户端错误信息：暂存与限流', () => {
  it('设备暂存', () => {
    bilingual(
      deviceStorage,
      [
        '客户端错误信息（见第（八）项）',
        '超过7天仍没发出的',
        '还可能在您的设备上保存一份原始记录',
        '再删除这份原始记录，它不会发给我们',
      ],
      [
        'keep client error information (see item (8))',
        'still unsent after 7 days',
        'may also save a raw record on your device',
        'then deletes the raw record, which is not sent to us',
      ],
    )
  })

  it('日志和限流', () => {
    bilingual(
      logsAndLimits,
      ['重置密码、给插件填密钥、添加外部服务和发送错误信息还会按 IP 地址限流'],
      [
        'resetting passwords, entering a key for a plugin, adding an external service, and sending error information are also rate-limited by IP address',
      ],
    )
  })
})

describe('载明客户端错误信息：公开和接收方', () => {
  it.each([
    ['用途', purposes],
    ['跨境传输', transfers],
    ['公开说明', publication],
    ['GitHub 行', githubRow],
  ] as const)('%s', (_, locate) => {
    bilingual(locate, ['客户端错误信息'], ['client error information'])
  })

  it('亚马逊云科技行', () => {
    bilingual(awsRow, ['使用记录和客户端错误信息'], ['usage records, and client error information'])
  })
})

describe('载明客户端错误信息：保存期限和主要变化', () => {
  it('服务日志行', () => {
    bilingual(
      serviceLogRow,
      ['含客户端错误信息', '14天'],
      ['including client error information', '14 days'],
    )
  })
})

describe('载明使用记录：记什么和怎么关', () => {
  it.each([
    [
      '使用记录开头段',
      usageIntro,
      ['开关时起', '这次使用的会话编号和先后顺序', '使用记录里没有您写的任何内容'],
      [
        'once mysecretary offers the "Usage statistics" switch',
        'an identifier and sequence number for that session of use',
        'contain nothing you have written',
      ],
    ],
    [
      '打开和浏览条',
      usageOpening,
      ['会在您登录后记到您的账号里'],
      ["added to your account's records after you log in"],
    ],
    ['聊天条', usageChat, ['消息长短属于哪一档'], ['which length range the message falls in']],
    [
      '任务和日历条',
      usageTasks,
      ['勾选完成时比计划早或晚几天', '任务是年、季、月、周还是日的'],
      [
        'how many days early or late you marked it complete',
        'whether a task is for a year, quarter, month, week, or day',
      ],
    ],
    [
      '插件条',
      usagePlugins,
      ['自建插件、您接入的外部服务和从市场装的插件，都不记名称和您记下的内容'],
      [
        'external services you connected, and plugins installed from the market',
        "we do not record the plugin's name or what you recorded in it",
      ],
    ],
    [
      '充值点数和反馈条',
      usageTopUps,
      ['下单、付款和退款的套餐和金额'],
      ['the package and amount of each order, payment, and refund'],
    ],
    [
      '使用记录结尾段',
      usageClosing,
      [
        '仍能对回您的账号',
        '这个开关默认打开',
        '关闭后停止记录并删除已有的使用记录',
        '不受这个开关控制',
      ],
      [
        'we can still link it back to your account',
        'The switch is on by default',
        'existing usage records are deleted',
        'is not controlled by this switch',
      ],
    ],
  ] as const)('%s', (_, locate, zh, en) => {
    bilingual(locate, [...zh], [...en])
  })
})

describe('载明使用记录：查询单个账号留下的记录', () => {
  it('使用记录结尾段', () => {
    bilingual(
      usageClosing,
      ['在服务日志里保留14天', '可能留有您的用户编号'],
      ['stay in our service logs for 14 days', 'may retain your user ID'],
    )
  })
})

describe('载明使用记录：暂存和保存期限', () => {
  it('设备暂存', () => {
    bilingual(
      deviceStorage,
      [
        '使用记录（见第（十四）项）',
        '为使用统计保存您的用户编号',
        '各项系统权限上一次的结果',
        '会立即从您当时使用的设备上删除',
        '发现统计已关闭或那台设备上的登录已失效时才删除',
        '手机系统自带的备份里可能还有一份',
      ],
      [
        'usage records (see item (14))',
        'your user ID is also kept on your device for usage statistics',
        'the last result of each system permission request',
        'deleted immediately from the device you are using',
        'finds that the statistics are off or that your login on that device is no longer valid',
        'own backup may also hold a copy',
      ],
    )
  })

  it('使用记录行', () => {
    bilingual(
      usageRow,
      ['超过180天', '注销账号时删除', '备份中再保留约10天', '不含任何个人标识'],
      [
        'more than 180 days old',
        'delete your account',
        'about another 10 days',
        'no personal identifier',
      ],
    )
  })
})

describe('载明使用记录：用途、依据、权利和接收方', () => {
  it.each([
    ['用途', purposes, '分析功能的使用情况来改进产品', 'analyzing how features are used'],
    ['法律依据', legalBases, '记录我的秘书的使用情况', 'recording how you use mysecretary'],
    ['自助途径', selfService, '可以关闭使用数据统计', 'turn off usage statistics'],
    ['亚马逊云科技行', awsRow, '使用记录', 'usage records'],
    ['一（十五）', notCollected, '功能和用途直接相关', 'features and purposes above'],
  ] as const)('%s', (_, locate, zh, en) => {
    bilingual(locate, [zh], [en])
  })
})

// 以下是 V3.6 的新增断言，按组分开：去掉一组只删它的 describe
const termsItem =
  (zh: string, en: string): Locate =>
  (language) =>
    paragraph(html('terms', language), language === 'zh' ? zh : en)

function gone(type: LegalDocumentType, zh: string[], en: string[]) {
  lacks(html(type, 'zh'), zh)
  lacks(html(type, 'en'), en)
}

const serviceContent = privacyItem(
  '（四）我的秘书的服务内容信息',
  '(4) mysecretary service content',
)
const providing = privacyItem('（一）提供服务', '(1) Providing the service')
const deepseekRow = recipientRow('DeepSeek', 'DeepSeek')
const voiceItem = privacyItem('（九）语音信息', '(9) Voice information')
const feedbackItem = privacyItem('（七）意见反馈：', '(7) Feedback:')
const settingsItem = privacyItem('（三）我的秘书的设置信息', '(3) mysecretary settings')
const orderItem = privacyItem('（五）点数和订单信息', '(5) Points and order information')
const selfBuiltItem = privacyItem('4. 自建插件：', '4. Self-built plugins:')

describe('载明复盘建议的数据：保存的内容和期限', () => {
  it('第一条（四）', () => {
    bilingual(
      serviceContent,
      [
        '目标要不要拆成任务，目标算在哪个更大的目标里；任务归到哪些目标，以及后来从哪些目标里去掉了；目标达成了还是没做到，以及您说的或填写的没做到的原因；您让助手写的复盘建议',
      ],
      [
        'whether a goal is to be split into tasks, and which larger goal it counts toward; which goals a task belongs to, and which goals it was later removed from; whether a goal was achieved or missed, and the reason you gave for missing it; the review advice you ask the assistant to write',
      ],
    )
  })

  it.each([
    ['保存期限表', retentionRow('聊天消息', 'Chat messages')],
    ['亚马逊云科技行', awsRow],
  ] as const)('%s', (_, locate) => {
    bilingual(locate, ['复盘建议'], ['review advice'])
  })
})

describe('载明复盘建议的数据：发送给 DeepSeek 的内容', () => {
  it('第二条（一）', () => {
    bilingual(
      providing,
      [
        '聊天里查到的和您正在看的页面上的任务和目标',
        '您在复盘页让助手写建议时',
        '不含聊天内容、习惯文字、昵称和秘书名字',
        '包括目标要不要拆成任务、目标算在哪个更大的目标里、任务归到哪些目标、目标的结果和没做到的原因',
        '您正在看的那一期（一周、一个月、一个季度或一年）和前一期的安排数和勾选完成数',
        '您正在看的那一期延期最多的任务的标题和次数',
        '那一期到期的目标和结果',
        '还会发送您正在看的那一期到期的目标',
      ],
      [
        'the tasks and goals looked up in chat or shown on the page you are viewing',
        'when you ask the assistant to write advice on the review page',
        'but not your chat content, habits, nickname, or assistant name',
        'including whether a goal is to be split into tasks, which larger goal it counts toward, which goals a task belongs to, the results of goals, and the reasons for missed ones',
        'in the period you are viewing (a week, month, quarter, or year) and in the period before it',
        'the most postponed tasks in the period you are viewing',
        'the goals due in that period and their results',
        'when you chat on the review page, the goals due in the period you are viewing',
      ],
    )
  })

  it('DeepSeek 行', () => {
    bilingual(
      deepseekRow,
      [
        '在您要求时写复盘建议',
        '任务（含目标要不要拆成任务、目标算在哪个更大的目标里、任务归到哪些目标、目标的结果和没做到的原因）',
        '写复盘建议时只有您正在看的那一期（一周、一个月、一个季度或一年）和前一期',
        '另外附带您正在看的那一期到期的目标',
      ],
      [
        'writing review advice and sorting finished tasks into categories when you ask for it',
        'tasks (including whether a goal is to be split into tasks, which larger goal it counts toward, which goals a task belongs to, the results of goals, and the reasons for missed ones)',
        'for writing review advice, only',
        'in the period you are viewing (a week, month, quarter, or year) and in the period before it',
        'also the goals due in the period you are viewing',
      ],
    )
  })

  it('跨境传输', () => {
    bilingual(
      transfers,
      ['写复盘建议用到的任务和目标数据'],
      ['the task and goal data used to write review advice'],
    )
    gone(
      'privacy',
      ['聊天内容、必要上下文和您交给', '聊天内容、任务以及必要的上下文'],
      [
        'chat content, necessary context, and plugin content',
        'Chat content, tasks, and necessary context',
      ],
    )
  })
})

describe('载明复盘建议的数据：旧说法不再出现', () => {
  it('四份正文', () => {
    for (const doc of all('zh')) lacks(doc, ['那个月', '前一个月'])
    for (const doc of all('en')) lacks(doc, ['that month', 'the month before'])
  })
})

describe('载明复盘建议的数据：协议里的同意', () => {
  it('第六条（二）', () => {
    bilingual(
      termsItem('（二）您在此明确同意', '(2) You hereby expressly consent'),
      ['您让助手写复盘建议或给做完的事归类时用到的任务和目标数据'],
      [
        'the task and goal data used when you ask the assistant to write review advice or sort finished tasks',
      ],
    )
    gone('terms', ['必要的上下文、聊天里查到的飞书笔记'], ['necessary context, Feishu notes'])
  })
})

describe('载明网页版充值的数据：标签页里的临时记录', () => {
  it('第一条（二）', () => {
    bilingual(
      deviceStorage,
      [
        '这一笔的支付订单号、有没有从支付宝返回，和您的用户编号',
        '没有结果的，关闭这个标签页后删除',
      ],
      [
        'the payment order number, whether you have come back from Alipay, and your user ID in the current browser tab',
        'if there is no result, they are deleted when you close the tab',
      ],
    )
  })
})

describe('载明网页版充值的数据：订单信息和交给支付宝的内容', () => {
  it('第一条（五）', () => {
    bilingual(
      orderItem,
      [
        '记录是在 App 还是网页版下的单',
        '打码后的支付宝账号、支付宝用户编号',
        '不保存',
        '不含您的用户编号、昵称和邮箱',
      ],
      [
        'whether the order was placed in the app or the web version',
        'masked Alipay account, Alipay user ID',
        'do not store them',
        'it does not include your user ID, nickname, or email address',
      ],
    )
  })
})

describe('载明网页版充值的数据：支付宝和 Apple 行', () => {
  it('接收方表', () => {
    bilingual(
      recipientRow('支付宝', 'Alipay'),
      ['网页版开通付款后也包括网页版'],
      ['and the web version once payment is available there'],
    )
    bilingual(
      recipientRow('Apple', 'Apple'),
      ['目前 iOS App 内未开放充值'],
      ['not currently available in the iOS app'],
    )
    gone(
      'privacy',
      ['对账和退款（Android）', '目前 iOS 未开放充值'],
      ['point top-ups (Android)', 'not currently available on iOS'],
    )
  })
})

describe('载明访问日志记录网址：支付返回的网址', () => {
  it('第一条（八）', () => {
    bilingual(
      logsAndLimits,
      [
        '支付订单号、交易号、支付金额和支付宝的签名',
        '这些网址同样记在访问日志里',
        '只用来在登录后回到充值页',
      ],
      [
        "the payment order number, transaction number, payment amount, Alipay's signature",
        'recorded in the access logs as well',
        'only so that you can return to the top-up page after logging in',
      ],
    )
  })
})

describe('载明点数退款和支付渠道：网页版的付款渠道和公示', () => {
  it.each([
    [
      '（一）点数机制',
      '(1) Points mechanism',
      '按照 App 或网页版公示的计费口径',
      'published in the app or the web version',
    ],
    [
      '（二）赠送点数',
      '(2) Bonus points',
      '以 App 或网页版公示为准',
      'published in the app or the web version',
    ],
    [
      '（三）充值：',
      '(3) Top-ups:',
      '网页版开通付款后，也使用支付宝',
      'also Alipay in the web version once payment is available there',
    ],
    [
      '（五）退款：',
      '(5) Refunds:',
      '以 App 或网页版公示为准',
      'published in the app or the web version',
    ],
  ])('%s', (zhMarker, enMarker, zh, en) => {
    bilingual(termsItem(zhMarker, enMarker), [zh], [en])
  })

  it('不含只写 App 的旧说法', () => {
    gone(
      'terms',
      ['按照 App 内公示', '以 App 内公示为准', 'App 内充值页'],
      ['published in the app.', 'in-app top-up page'],
    )
  })
})

describe('载明练习计划的数据：起草和使用计划', () => {
  it('第一条（十）第 4 点', () => {
    bilingual(
      selfBuiltItem,
      [
        '让 AI 起草练习计划时',
        '我们的服务器不保存这段话',
        '起草的计划在您保存插件以后才存到服务器',
        '照计划排练习时，计划内容会发送给 DeepSeek',
      ],
      [
        'When you have AI draft a practice plan',
        'is not stored on our servers',
        'only after you save the plugin',
        'the plan is sent to DeepSeek',
      ],
    )
    gone(
      'privacy',
      ['记录项目、提示词和您写好的内容', '热量、睡眠、体重这类'],
      ['prompts, and content you wrote', 'calories, sleep, or weight'],
    )
  })

  it('DeepSeek 行', () => {
    bilingual(
      deepseekRow,
      ['在您要求时起草练习计划', '起草计划时写的话', '开始练习时说的话'],
      [
        'drafting practice plans when you ask for it',
        'write to have a plan drafted',
        'the phrases that start practice plans',
      ],
    )
  })
})

describe('载明练习计划的数据：浏览器里暂存的草稿', () => {
  it('第一条（二）', () => {
    bilingual(
      deviceStorage,
      [
        '包括试写时填的内容和写出来的结果、起草练习计划时写的话和起草好的计划',
        '都没有的，关闭这个标签页后删除',
      ],
      [
        'including what you entered for a trial and its result, what you wrote to have a practice plan drafted, and the drafted plan',
        'otherwise it is deleted when you close the tab',
      ],
    )
  })
})

describe('载明练习计划的数据：协议的健康提示', () => {
  it('第四条（六）', () => {
    bilingual(
      termsItem('（六）自建插件', '(6) In self-built plugins'),
      ['提示词和练习计划', 'AI 起草的练习计划，仅供个人参考，不构成医疗或健康建议'],
      [
        'prompts, and practice plans yourself',
        'practice plans drafted by AI are for personal reference only and are not medical or health advice',
      ],
    )
    gone(
      'terms',
      ['记录项目和提示词。', '仅供个人记录参考'],
      ['record fields and prompts yourself', 'for personal record keeping only'],
    )
  })
})

describe('载明插件记录与健康信息：照计划生成的任务', () => {
  it('第一条（十）第 2 点', () => {
    bilingual(
      privacyItem('2. 目标计划类插件', '2. Goal-plan plugins'),
      ['以及带练习计划的自建插件和市场插件', '排期信息（例如说好的日子和时间、已经排到哪一天）'],
      [
        'self-built plugins and market plugins with a practice plan',
        'scheduling details (for example, the days and time you agreed on and how far practice has been scheduled)',
      ],
    )
    gone(
      'privacy',
      ['按您的回答生成', '卸载插件后仍然保留'],
      ['from your answers', 'remain after you uninstall the plugin'],
    )
  })
})

describe('保留日历语音和反馈的披露：语音输入的方式', () => {
  it('第一条（九）', () => {
    bilingual(
      voiceItem,
      ['您使用语音输入时', '网页版里从点一下开始'],
      ['when you use voice input', 'from the tap that starts recording'],
    )
  })

  it.each([
    ['第二条（一）', providing],
    ['亚马逊云科技行', awsRow],
    ['协议第六条（八）', termsItem('（八）语音输入', '(8) Voice input')],
  ] as const)('%s', (_, locate) => {
    bilingual(locate, ['语音输入'], ['voice input'])
  })

  it('第五条（八）的浏览器权限', () => {
    bilingual(
      selfService,
      ['网页版是在浏览器设置里关闭通知和麦克风权限'],
      ['notification and microphone permissions in your browser settings'],
    )
  })

  it.each(['terms', 'privacy'] as const)('不含旧说法：%s', (type) => {
    gone(
      type,
      ['使用按住说话', '您按住说话时', '按住说话时的实时音频'],
      ['press-and-hold', 'press and hold to speak'],
    )
  })
})

describe('保留日历语音和反馈的披露：反馈的入口和内容', () => {
  it.each([
    ['第一条（七）', feedbackItem],
    ['第四条（二）', publication],
    ['协议第六条（七）', termsItem('（七）意见反馈：', '(7) Feedback:')],
  ] as const)('%s', (_, locate) => {
    bilingual(
      locate,
      ['App 的「我的」页或网页版的「设置」里提交'],
      ['of the app or in Settings in the web version'],
    )
  })

  it('从 App 提交的才带平台和版本号', () => {
    bilingual(
      feedbackItem,
      ['从 App 提交的，还有 App 平台和版本号'],
      ['when you submit from the app, also the app platform and version number'],
    )
  })

  it.each(['terms', 'privacy'] as const)('不含旧说法：%s', (type) => {
    gone(type, ['您在「我的」页提交'], ['on the "Me" page is'])
  })
})

describe('载明昵称两处共用：网页版的修改位置', () => {
  it('第一条（三）', () => {
    bilingual(
      settingsItem,
      ['账号页面、App 的“我的”页或网页版的“设置”里修改'],
      ['account page, on the "Me" page of the app, or in Settings in the web version'],
    )
    gone('privacy', ['账号页面或“我的”页面修改'], ['account page or the "Me" page'])
  })
})

describe('载明网页版的功能和设置位置：提醒和联网搜索', () => {
  it('协议第四条（一）', () => {
    bilingual(
      termsItem('（一）本服务包括', '(1) The Service includes'),
      ['网页版在电脑上打开网页期间，由浏览器弹出通知'],
      ['in the web version, browser notifications on a computer while the page is open'],
    )
  })

  it('协议第四条（三）', () => {
    bilingual(
      termsItem('（三）联网搜索是可选功能', '(3) Web search is an optional feature'),
      ['App 版本或网页版为准', '搜索时 App 或网页版里显示的点数'],
      [
        'the app version or web version you use',
        'in the app or the web version at the time of the search',
      ],
    )
  })

  it('不含旧说法', () => {
    gone(
      'terms',
      ['Android 上为本地通知', '使用的 App 版本为准', '按 App 内公示的点数'],
      [
        'local notifications on Android',
        'depends on the app version you use',
        'points as shown in the app.',
      ],
    )
  })
})

describe('载明网页版的功能和设置位置：时区和习惯文字', () => {
  it('时区', () => {
    bilingual(
      settingsItem,
      ['时区由 App 或网页版自动同步'],
      ['synced automatically by the app or the web version'],
    )
  })

  it('习惯文字', () => {
    bilingual(
      selfService,
      ['网页版的「设置」里查看并清除助手记住的习惯文字'],
      ['in Settings in the web version'],
    )
  })

  it('不含旧说法', () => {
    gone(
      'privacy',
      ['时区由 App 自动同步', '我的秘书「我的」页查看'],
      ['synced automatically by the app.', 'remembers on the "Me" page of mysecretary'],
    )
  })
})

describe('载明插件记录与健康信息：试写结果的旧说法不再出现', () => {
  it('隐私政策', () => {
    gone('privacy', ['试写结果不保存'], ['trial result is not saved'])
  })
})

describe('载明网页版充值的数据：支付宝行的信息种类', () => {
  it('接收方表', () => {
    bilingual(
      recipientRow('支付宝', 'Alipay'),
      [
        '固定的商品名称、付款期限、完成付款需要的技术信息',
        '退款请求号和固定的退款原因',
        '支付宝还会从您的浏览器得到 IP 地址、浏览器信息',
      ],
      [
        'a fixed product name, the payment deadline, and the technical details needed for the payment',
        'the refund request number and a fixed refund reason',
        'Alipay also gets your IP address, browser information',
      ],
    )
  })
})

describe('载明设备上的记录：记了什么', () => {
  it('第一条（二）', () => {
    bilingual(
      deviceStorage,
      [
        '今天是否问候过您、每日卡片是否显示过、您在 App 里选择的头像、提醒和朗读的开关、网页版已经弹过的提醒',
        '有的带有您的用户编号',
      ],
      [
        'whether you have been greeted today, whether the daily cards have been shown, the avatars you chose in the app, the switches for reminders and reading aloud, and which reminders have already appeared in the web version',
        'some of these include your user ID',
      ],
    )
  })
})

describe('载明设备上的记录：退出和注销以后', () => {
  it('第一条（二）', () => {
    bilingual(
      deviceStorage,
      [
        '退出登录、注销账号后仍保留，直到您清除网站数据或卸载 App（手机系统自带的备份里可能还有一份）',
      ],
      [
        "They remain after you log out or delete your account, until you clear the site data or uninstall the app (your phone system's own backup may also hold a copy)",
      ],
    )
  })
})

describe('载明设备上的记录：App 里排好的提醒', () => {
  it('第一条（二）', () => {
    bilingual(
      deviceStorage,
      [
        '任务标题、插件名称和提醒文字会交给您的手机系统',
        '您在 App 里退出登录、注销账号时清除',
        '已经排好的提醒可能还会留在手机上并继续弹出',
      ],
      [
        'task titles, plugin names, and reminder text are handed to your phone system',
        'cleared when you log out or delete your account in the app',
        'reminders already scheduled may stay on your phone and keep appearing',
      ],
    )
  })
})

// 以下是 V3.7 的新增断言
const starting = (type: LegalDocumentType, language: Language, start: string) =>
  only(
    paragraphs(html(type, language)).filter((p) => p.startsWith(start)),
    start,
  )

type Where = readonly [LegalDocumentType, Language, string, readonly string[]]
const startingContains = (items: readonly Where[]) => {
  for (const [type, language, start, expected] of items) {
    contains(starting(type, language, start), [...expected])
  }
}
const rowsContain = (language: Language, items: readonly (readonly [string, string])[]) => {
  for (const [first, expected] of items) {
    expect(row(retention(language), first)).toContain(expected)
  }
}

describe('载明博客互动的数据', () => {
  it('阅读量', () => {
    startingContains([
      [
        'privacy',
        'zh',
        '阅读量：',
        [
          '停留约5秒',
          '摘要，只放在内存里',
          '以及第一次和最近一次计数的时间',
          '不记录谁看了什么',
          '不使用 Cookie 和浏览器存储',
          '分别保留30天和14天',
        ],
      ],
      [
        'privacy',
        'en',
        'View counts:',
        [
          'stay for about 5 seconds',
          'held only in memory',
          'plus the times of the first and latest counted views',
          'does not record who read what',
          'no cookies or browser storage',
          '30 and 14 days respectively',
        ],
      ],
    ])
  })

  it('读者数据和评论草稿', () => {
    startingContains([
      [
        'privacy',
        'zh',
        '点赞、收藏、关注、评论和举报：',
        [
          '账号编号、昵称和昵称修改过的次数',
          '您举报了哪条评论',
          '评论发出后不能修改',
          '博客不保存您的邮箱',
          '当前标签页里',
        ],
      ],
      [
        'privacy',
        'en',
        'Likes, saved posts, follows, comments, and reports:',
        [
          'your account number, your nickname, and how many times it has been changed',
          'which comments you reported',
          'Comments cannot be edited once posted',
          'The blog does not store your email',
          'current browser tab',
        ],
      ],
    ])
  })

  it('保存期限', () => {
    rowsContain('zh', [
      ['博客的读者资料', '解除禁止或注销账号'],
      ['博客的点赞和收藏', '注销账号'],
      ['博客的评论', '评论已删除'],
      ['对评论的举报', '注销账号'],
      ['阅读量', '长期保留'],
      ['阅读量', '以及第一次和最近一次计数的时间'],
      ['博客收到的注销标记', '只含账号编号和收到通知的时间'],
      ['博客收到的注销标记', '至少1天'],
    ])
    rowsContain('en', [
      ['Blog reader record', 'until the bar is lifted'],
      ['Likes and saved posts on the blog', 'delete your account'],
      ['Comments on the blog', 'Comment deleted'],
      ['Reports of comments', 'delete your data or your account'],
      ['View counts', 'kept long-term'],
      ['View counts', 'plus the times of the first and latest counted views'],
      [
        'Account deletion marker received by the blog',
        'only the account number and the time the notice was received',
      ],
      ['Account deletion marker received by the blog', 'at least 1 day'],
    ])
    for (const doc of all('zh')) lacks(doc, ['只含账号编号）'])
    for (const doc of all('en')) lacks(doc, ['(account number only)'])
  })

  it('用途、接收方和自助途径', () => {
    expect(row(table(html('privacy', 'zh'), '产品'), '博客')).toContain('陆续开放')
    expect(row(table(html('privacy', 'en'), 'Product'), 'blog')).toContain('being opened gradually')
    expect(row(recipients('zh'), '亚马逊云科技')).toContain('博客的点赞、收藏、关注、评论、举报')
    expect(row(recipients('en'), 'Amazon Web Services')).toContain(
      'likes, saved posts, follows, comments, reports, author records, posts, images, and review records',
    )
    startingContains([
      ['privacy', 'zh', '（八）日志和网络信息', ['按 IP 地址或您的账号编号限流']],
      ['privacy', 'zh', '（十五）', ['您在博客写的评论、文章、简介和上传的图片除外']],
      ['privacy', 'zh', '（一）提供服务', ['统计文章的阅读量']],
      ['privacy', 'zh', '（三）安全', ['审核博客上的评论和处理举报']],
      ['privacy', 'zh', '（四）法律依据', ['审核评论和处理举报']],
      ['privacy', 'zh', '（三）安全', ['审核在博客提交的文章']],
      ['privacy', 'zh', '（四）法律依据', ['审核在博客提交的文章']],
      ['privacy', 'zh', '（一）存储地点', ['博客的数据库、博客的图片']],
      [
        'privacy',
        'zh',
        '（八）自助途径',
        ['blog.curryxu.com/me', '导出或删除您的点赞、收藏、关注、评论和举报'],
      ],
      ['privacy', 'en', '(8) Logs and network information', ['by your account number']],
      ['privacy', 'en', '(15)', ['the comments, posts, and bio you write']],
      ['privacy', 'en', '(1) Providing the service', ['counting views of posts']],
      ['privacy', 'en', '(3) Security', ['reviewing comments and handling reports']],
      ['privacy', 'en', '(4) Legal bases', ['reviewing comments and handling reports']],
      ['privacy', 'en', '(3) Security', ['reviewing posts submitted on the blog']],
      ['privacy', 'en', '(4) Legal bases', ['reviewing posts submitted on the blog']],
      ['privacy', 'en', '(1) Storage location', ['blog databases, images on the blog']],
      [
        'privacy',
        'en',
        '(8) Self-service',
        [
          'blog.curryxu.com/me',
          'export or delete your likes, saved posts, follows, comments, and reports',
        ],
      ],
    ])
  })
})

describe('载明博客内容谁能看到', () => {
  const zh = '（二）博客上的评论和文章会公开'
  const en = '(2) Comments and posts on the blog are public'

  it('评论和数量公开', () => {
    startingContains([
      [
        'privacy',
        'zh',
        zh,
        [
          '评论正文、昵称、评论时间',
          '阅读量也公开',
          '下次在博客点赞、收藏、关注、评论或举报时更新',
          '收不回这些副本',
        ],
      ],
      [
        'privacy',
        'en',
        en,
        [
          'the text of your comments, your nickname, when you commented',
          'the next time you like, save, follow, comment, or report',
          'cannot recall those copies',
        ],
      ],
    ])
  })

  it('不公开的部分', () => {
    startingContains([
      [
        'privacy',
        'zh',
        zh,
        [
          '只有您自己和审核的人能看到',
          '看不到您的邮箱，也看不到是谁举报的',
          '审核评论的人只有我们',
        ],
      ],
      [
        'privacy',
        'en',
        en,
        [
          'only by you and the reviewers',
          'not your email or who made a report',
          'Comments are reviewed only by us',
        ],
      ],
    ])
  })
})

describe('载明博客作者的数据', () => {
  it('作者段落', () => {
    startingContains([
      [
        'privacy',
        'zh',
        '博客作者：',
        [
          '去掉拍摄地点',
          '账号编号、邮箱、审核状态和原因不公开',
          '浏览器里留一份备份',
          '已注销的作者',
          '请在注销前先退出写作',
        ],
      ],
      [
        'privacy',
        'en',
        'Blog authors:',
        [
          'where a photo was taken is removed',
          'are not made public',
          'backed up in your browser',
          'Former author',
          'stop being an author before you delete your account',
        ],
      ],
    ])
  })

  it('停用以后和删除后的记录', () => {
    startingContains([
      [
        'privacy',
        'zh',
        '博客作者：',
        ['我们停用您的作者资格，或者暂停所有人的写作时', '单独留下您的账号编号和停用的时间'],
      ],
      [
        'privacy',
        'en',
        'Blog authors:',
        ['withdraw your author status or pause writing', 'we separately keep your account number'],
      ],
    ])
    rowsContain('zh', [
      ['博客的作者资料', '退出写作或注销账号'],
      ['停用作者资格的记录', '退出写作不会删除它'],
      ['博客的文章和草稿', '不能单独删除'],
      ['博客的文章和草稿', '包括等待审核和没通过审核的文章'],
      ['上传到博客的图片', '30天内可以恢复'],
      ['草稿、文章和图片删除后留下的记录', '长期保留'],
      [
        '博客的审核记录',
        '等待审核的，保存到您撤回提交、下线文章或者审核通过；没通过或下架的，保存到您再次提交、放弃修改或者删除草稿，原因只留最近一次；您退出写作或注销账号时，都会删除',
      ],
    ])
    rowsContain('en', [
      ['Blog author record', 'stop being an author or delete your account'],
      [
        'Record that your author status was withdrawn',
        'stopping being an author does not delete it',
      ],
      ['Blog posts and drafts', 'cannot be deleted on their own'],
      ['Blog posts and drafts', 'waiting for review or were not approved'],
      ['Images uploaded to the blog', 'within 30 days'],
      ['Records that remain after drafts, posts, and images are deleted', 'Kept long-term'],
      [
        'Review records on the blog',
        'While waiting for review: kept until you withdraw the submission, unpublish the post, or it is approved; if not approved or taken down: kept until you submit again, discard the changes, or delete the draft, with only the latest reason kept; all are deleted when you stop being an author or delete your account',
      ],
    ])
  })
})

describe('载明评论规则和作者守则', () => {
  it('评论规则和违规措施', () => {
    startingContains([
      [
        'terms',
        'zh',
        '（三）在博客评论时',
        [
          '经审核通过后才公开',
          '含网址的评论也一样（我们自己的评论除外）',
          '自动隐藏',
          '我们可以隐藏或删除违反本协议的评论',
        ],
      ],
      [
        'terms',
        'en',
        '(3) When commenting',
        [
          'only after approval',
          'containing a web address',
          '(except our own comments)',
          'hidden automatically',
          'We may hide or delete comments',
        ],
      ],
      ['terms', 'zh', '（三）您严重违反', ['禁止在博客评论、下架文章、停用作者资格']],
      ['terms', 'en', '(3) If you seriously violate', ['bar you from commenting on the blog']],
      ['terms', 'zh', '（五）博客上由用户写的', ['不代表我们']],
      ['terms', 'en', '(5) Articles and comments written', ['do not represent ours']],
    ])
  })

  it('作者守则', () => {
    startingContains([
      [
        'terms',
        'zh',
        '（四）作者守则',
        [
          '原创的或您有权使用',
          '经我们审核通过后才公开',
          '修改已公开的内容也要审核',
          '恢复之前您不能写作，退出后也不能重新开始',
          '我们会限制可以开始写作的账号数量',
          'support@curryxu.com',
        ],
      ],
      [
        'terms',
        'en',
        '(4) Author guidelines',
        [
          'your own or that you have the right to use them',
          'become public only after we approve them',
          'changes to what is already public are reviewed as well',
          'start again after you stop being an author',
          'We limit how many accounts can start writing',
        ],
      ],
      ['terms', 'zh', '（三）博客：', ['用户写的文章经我们审核后才公开']],
      ['terms', 'zh', '（一）本服务包括', ['这些功能陆续开放', '您写的文章经我们审核后才公开']],
      ['terms', 'zh', '（一）为向您提供本服务', ['您在博客的点赞']],
      [
        'terms',
        'en',
        '(3) Blog:',
        ['articles written by users become public only after we approve them'],
      ],
      ['terms', 'en', '(1) The Service includes', ['opened gradually']],
      ['terms', 'en', '(1) To provide the Service', ['your likes, saved posts']],
    ])
  })
})

describe('载明作者文章的权利', () => {
  it('授权范围', () => {
    startingContains([
      [
        'terms',
        'zh',
        '（四）作者在博客写的文章',
        ['著作权归作者', '免费地审核它们', '除此之外我们不使用它们，也不转让给别人', '站点地图'],
      ],
      [
        'terms',
        'en',
        '(4) Copyright',
        [
          'belongs to the author',
          'to review them',
          'we will not use them for anything else or transfer them to anyone else',
          'sitemap',
        ],
      ],
      ['terms', 'zh', '（二）您输入的内容', ['您删除后，我们停止展示']],
      ['terms', 'en', '(2) The content you enter', ['once you delete them, we stop showing them']],
    ])
  })

  it('退出和注销', () => {
    startingContains([
      [
        'terms',
        'zh',
        '（四）作者在博客写的文章',
        [
          '下线或删除后，我们停止展示',
          '上述授权继续有效',
          '没有先退出写作就注销账号的，我们删除全部文章和图片',
        ],
      ],
      [
        'terms',
        'en',
        '(4) Copyright',
        [
          'we stop showing it',
          'this authorization continues',
          'we delete all your articles and images',
        ],
      ],
    ])
  })
})

describe('载明博客的数据处理：旧说法不再出现', () => {
  it('四份正文', () => {
    for (const doc of all('zh')) {
      lacks(doc, [
        '没有评论，也不要求您填写任何内容',
        '博客的服务器没有保存读者的账号数据',
        '以后博客增加评论等功能时，我们会先更新本政策',
      ])
    }
    for (const doc of all('en')) {
      lacks(doc, [
        'there are no comments',
        'holds no account data about its readers',
        'update this Policy first',
      ])
    }
  })
})

describe('载明注销与保存期限：博客的数据和作者图片', () => {
  it('两份文件的注销段落', () => {
    for (const clause of deletionClauses('zh')) {
      contains(clause, [
        '为通知我的秘书和博客清除数据',
        '评论已删除',
        '博客作者的图片文件在删除约30天后清除',
      ])
    }
    for (const clause of deletionClauses('en')) {
      contains(clause, [
        'so that mysecretary and the blog can be told to clear their data',
        'Comment deleted',
        'image files of blog authors are removed about 30 days after deletion',
      ])
    }
    expect(deletionClauses('zh')[0]).toContain('第一条第（二）项和第（十一）项')
    expect(deletionClauses('en')[0]).toContain('Sections 1(2) and 1(11)')
    rowsContain('zh', [['数据库备份', '您自己删除的']])
    rowsContain('en', [['Database backups', 'data you delete yourself']])
  })
})

describe('载明插件记录与健康信息：插件的内部编号', () => {
  it.each([
    ['zh', '插件的内部编号、名称', '插件的内部编号', 'DeepSeek'],
    ['en', 'its internal number, name', 'their internal numbers', 'DeepSeek'],
  ] as const)('%s', (language, clause, inRow, name) => {
    contains(html('privacy', language), [clause])
    expect(row(recipients(language), name)).toContain(inRow)
  })
})

describe('载明博客作者的数据：下架停用日志、保留文章、停用权限和删除后的记录', () => {
  it('下架和停用的日志、保留文章时的评论、停用后的权限', () => {
    startingContains([
      [
        'privacy',
        'zh',
        '博客作者：',
        [
          '服务日志记下做了什么和内部编号，不记您的账号编号、笔名、文章内容和原因',
          '选择保留的，您自己在这些文章下写的评论会删除，被回复过的只留一句「评论已删除」',
          '您不能再写作和上传，也不能自己下线文章',
        ],
      ],
      [
        'privacy',
        'en',
        'Blog authors:',
        [
          'the service logs record what was done and internal numbers, but not your account number, pen name, what the post says, or the reason',
          'if you choose to keep them, the comments you wrote on those posts are deleted, and for a comment that has replies only the words "Comment deleted" remain',
          'you can no longer write or upload, and you cannot unpublish posts yourself',
        ],
      ],
    ])
  })

  it('主页地址单独保留和删除后的记录', () => {
    rowsContain('zh', [
      [
        '博客的作者资料',
        '公开过的主页地址会和退出写作或注销的月份一起单独长期保留，只用来防止别人冒用，不再对应您的账号',
      ],
      [
        '草稿、文章和图片删除后留下的记录',
        '时间、状态、发布过的文章用过的地址，图片还有尺寸、大小和文件格式',
      ],
      ['草稿、文章和图片删除后留下的记录', '这些记录只标明内容已删除，不再对应您的账号'],
    ])
    rowsContain('en', [
      [
        'Blog author record',
        'a page address that has been public is kept on its own long-term, together with the month you stopped or deleted your account, only so that nobody else can use it to pose as you, and is no longer linked to your account',
      ],
      [
        'Records that remain after drafts, posts, and images are deleted',
        'times, status, addresses used by published posts, and the dimensions, size, and file format of images',
      ],
      [
        'Records that remain after drafts, posts, and images are deleted',
        'these records only show that the content was deleted and are no longer linked to your account',
      ],
    ])
  })
})

// 以下是 V3.8 的新增断言
const deepSeekRow = (language: Language) => row(recipients(language), 'DeepSeek')

describe('载明聊天时发给 DeepSeek 的内容', () => {
  it.each([
    [
      'zh',
      [
        '包括最近的聊天记录',
        '不是当天发的消息会注明发送日期',
        '那一轮新建、修改、删除了几条任务，以及后来有没有撤销',
      ],
    ],
    [
      'en',
      [
        'including recent chat history',
        'messages from earlier days are marked with the date they were sent',
        'how many tasks were created, changed, or deleted in that turn and whether this was later undone',
      ],
    ],
  ] as const)('最近的聊天记录：%s', (language, expected) => {
    contains(providing(language), [...expected])
    contains(deepSeekRow(language), [...expected])
  })

  it.each([
    [
      'zh',
      '搜索结果和扣的点数（或者点数不够）会发送给 DeepSeek 用于回复',
      '联网搜索的结果和扣的点数（或者点数不够）',
    ],
    [
      'en',
      'the search results and the points charged (or the fact that you have too few points) are sent to DeepSeek so it can reply',
      'web search results and the points charged (or the fact that you have too few points)',
    ],
  ] as const)('联网搜索的结果和点数：%s', (language, inProviding, inRow) => {
    contains(providing(language), [inProviding])
    contains(deepSeekRow(language), [inRow])
  })
})

describe('载明消息时间和输入方式', () => {
  it.each([
    ['zh', '（四）我的秘书的服务内容信息', '每条消息的时间，以及您的消息是打字还是语音输入的'],
    [
      'en',
      '(4) mysecretary service content',
      'the time of each message, and whether you typed or spoke it',
    ],
  ] as const)('%s', (language, marker, expected) => {
    contains(paragraph(html('privacy', language), marker), [expected])
  })
})

describe('保留日历语音和反馈的披露：读屏录音和上滑发送', () => {
  const voice = (language: Language) =>
    paragraph(
      html('privacy', language),
      language === 'zh' ? '（九）语音信息' : '(9) Voice information',
    )

  it.each([
    [
      'zh',
      [
        'App 支持读屏操作以后',
        '您用手机的读屏等辅助功能操作麦克风按钮时，从操作一次开始，到再操作一次或录音自动停止为止',
      ],
    ],
    [
      'en',
      [
        'once voice input in the app supports screen readers',
        "if you use the microphone button with your phone's screen reader or another accessibility feature, from when you activate it until you activate it again or recording stops by itself",
      ],
    ],
  ] as const)('开着读屏功能时的录音：%s', (language, expected) => {
    contains(voice(language), [...expected])
  })

  it.each([
    [
      'zh',
      [
        '您发送后才作为聊天内容保存',
        'App 支持上滑发送以后，您按住说话，上滑再松开，识别完就直接发送',
      ],
      '您点击发送后才作为聊天内容保存',
    ],
    [
      'en',
      [
        'saved as chat content only after you send it',
        'once the app supports swiping up to send',
        'the text is sent as soon as recognition finishes',
      ],
      'only after you tap send',
    ],
  ] as const)('发送以后才保存和上滑发送：%s', (language, expected, gone) => {
    contains(voice(language), [...expected])
    for (const doc of all(language)) lacks(doc, [gone])
  })
})

// 以下是 V3.10 的新增断言
describe('载明有道云笔记的数据', () => {
  it('有道云笔记存什么和存多久', () => {
    contains(starting('privacy', 'zh', '5.「有道云笔记」'), [
      '连得上才加密保存',
      '同时保存您同意连接的时间',
      '聊天里的笔记卡片可能带有笔记全文',
    ])
    contains(starting('privacy', 'en', '5. Youdao Note:'), [
      'store it in encrypted form only if the connection works',
      'store when you agreed to connect',
      'may carry the full text of a note',
    ])
    contains(row(retention('zh'), '有道云笔记的密钥'), [
      '保存到您断开连接、卸载或删除插件，或注销账号',
    ])
    contains(row(retention('en'), 'Your Youdao Note key'), [
      'Kept until you disconnect, uninstall or delete the plugin, or delete your account',
    ])
    contains(paragraph(html('privacy', 'zh'), '（五）安全措施'), [
      '有道云笔记和外部服务的密钥加密保存',
    ])
    contains(paragraph(html('privacy', 'en'), '(5) Security measures'), [
      'the keys for Youdao Note and external services are stored encrypted',
    ])
  })

  it('有道云笔记发给谁和删不掉什么', () => {
    contains(starting('privacy', 'zh', '5.「有道云笔记」'), [
      '前200字',
      '前4000字',
      '发送给 DeepSeek 用于回复',
      '注销账号都不会删除它',
    ])
    contains(starting('privacy', 'en', '5. Youdao Note:'), [
      'first 200 characters',
      'first 4,000 characters',
      'sent to DeepSeek',
      'neither uninstalling the plugin nor deleting your account removes it',
    ])
    contains(row(recipients('zh'), '网易'), ['您的密钥', '搜索的词', '中国境内'])
    contains(row(recipients('en'), 'NetEase'), ['Your key', 'search words', 'Mainland China'])
    contains(paragraph(html('privacy', 'zh'), '（二）跨境传输'), ['笔记内容和搜索的词会发送给有道'])
    contains(paragraph(html('privacy', 'en'), '(2) International transfers'), [
      'your notes and search words are sent to Youdao',
    ])
    contains(starting('terms', 'zh', '（三）您连接飞书即同意'), [
      '连接有道云笔记、印象笔记，或者接入、安装外部服务，即同意',
    ])
    contains(starting('terms', 'en', '(3) By connecting Feishu'), [
      'By connecting Youdao Note or Yinxiang Biji, or connecting or installing an external service, you consent',
    ])
  })
})

describe('载明外部服务的数据', () => {
  it('外部服务存什么和存多久', () => {
    contains(starting('privacy', 'zh', '6. 您自己接入的外部服务'), [
      '我们保存它的地址、连接方式',
      '加密保存您填的密钥',
      '试的内容和结果我们不保存',
      '卸载时删除密钥和停用记录',
    ])
    contains(starting('privacy', 'en', '6. External services you connect yourself'), [
      'We store its address, how to connect to it',
      'we store the key you enter in encrypted form',
      'we do not store what you try or the result',
      'uninstalling it deletes the key and the record of functions switched off',
    ])
    contains(row(retention('zh'), '您接入的外部服务的设置'), ['保存到您删除该插件或注销账号'])
    contains(row(retention('en'), 'Settings of external services you connected'), [
      'Kept until you delete the plugin or delete your account',
    ])
  })

  it('外部服务发给谁和不发什么', () => {
    contains(starting('privacy', 'zh', '6. 您自己接入的外部服务'), [
      '发给对方的是您填的密钥',
      '请只接入您信任的服务',
    ])
    contains(starting('privacy', 'en', '6. External services you connect yourself'), [
      'what is sent to the service is the key you entered',
      'connect only services you trust',
    ])
    contains(row(recipients('zh'), '外部服务'), [
      '不发送您的邮箱、昵称、用户编号、任务和聊天记录',
      '由该服务决定',
    ])
    contains(row(recipients('en'), 'External services'), [
      'your email, nickname, user ID, tasks, and chat history are not sent',
      'Depends on the service',
    ])
    contains(row(recipients('zh'), 'DeepSeek'), ['装有外部服务时，每次聊天附带它的内部编号和名字'])
    contains(row(recipients('en'), 'DeepSeek'), [
      'while external services are installed, their internal numbers and names with every chat message',
    ])
    contains(paragraph(html('privacy', 'zh'), '（二）跨境传输'), ['在它所在的国家或地区处理'])
    contains(paragraph(html('privacy', 'en'), '(2) International transfers'), [
      'processed in the country or region where it operates',
    ])
  })

  it('协议里的外部服务规则', () => {
    contains(starting('terms', 'zh', '（七）您可以接入外部服务'), [
      '外部服务由第三方运营',
      '不再向您确认',
      '「试一次」也会真的改',
    ])
    contains(starting('terms', 'en', '(7) You can connect external services'), [
      'External services are run by third parties',
      'without asking you to confirm',
      '"Try it" really makes the change too',
    ])
  })
})

describe('载明复盘归类的数据', () => {
  it('归类存什么和存多久', () => {
    contains(paragraph(html('privacy', 'zh'), '（四）我的秘书的服务内容信息'), [
      '每件事归到哪一类、哪一小类',
      '按事情名字的摘要保存，不另存名字',
      '心理状况、家庭情况',
    ])
    contains(paragraph(html('privacy', 'en'), '(4) mysecretary service content'), [
      'the category and subcategory of each',
      'stored under a digest of the task name',
      'state of mind, family life',
    ])
    contains(row(retention('zh'), '聊天消息'), ['归类结果', '保存到您注销账号'])
    contains(row(retention('en'), 'Chat messages'), [
      'review advice and categories',
      'delete your account',
    ])
  })

  it('归类发给谁和不发什么', () => {
    contains(providing('zh'), ['您在复盘里点「AI 归类」时', '不含日期、备注和聊天内容'])
    contains(providing('en'), [
      'when you select "AI sort" in the review',
      'but no dates, notes, or chat content',
    ])
    contains(row(recipients('zh'), 'DeepSeek'), ['给做完的事归类时，只有您正在看的那一期里'])
    contains(row(recipients('en'), 'DeepSeek'), [
      'for sorting finished tasks, only the names of finished tasks in the period you are viewing',
    ])
  })
})

describe('载明插件市场的数据', () => {
  it('上架存什么和存多久', () => {
    contains(starting('privacy', 'zh', '7. 插件市场'), [
      '另外保存一份送审的内容',
      '不含您填的密钥和您记下的内容',
      '送审的内容当即删除',
      '只是从市场撤下',
      '没有人在用的整条删除',
    ])
    contains(starting('privacy', 'en', '7. Plugin market:'), [
      'store a separate copy of what you submit',
      'not any key you entered or anything you recorded',
      'deleted at once',
      'only removes it from the market',
      'deleted entirely',
    ])
    contains(row(retention('zh'), '申请上架的插件：送审的内容'), ['撤回或者没通过审核时删除'])
    contains(row(retention('en'), 'Plugins submitted to the market: what you submitted'), [
      'Deleted when you withdraw it or it is rejected',
    ])
    contains(row(retention('zh'), '申请上架的插件：上架的内容'), ['保存到您注销账号'])
    contains(row(retention('en'), 'Plugins submitted to the market: listed content'), [
      'Kept until you delete your account',
    ])
    contains(row(retention('zh'), '您对市场插件反映的问题'), ['保存到我们处理完或您注销账号'])
    contains(row(retention('en'), 'Problems you reported about market plugins'), [
      'Kept until we have handled them or you delete your account',
    ])
  })

  it('装别人的插件时发给谁', () => {
    contains(starting('privacy', 'zh', '7. 插件市场'), [
      '作者看不到是谁装的、记了什么',
      '会发到作者填的那个地址',
      '作者就能看到这些',
      '最多200字',
    ])
    contains(starting('privacy', 'en', '7. Plugin market:'), [
      'the author cannot see who installed it or what was recorded',
      'are sent to the address the author entered',
      'the author can see them',
      'up to 200 characters',
    ])
    contains(row(recipients('zh'), 'DeepSeek'), ['自建插件和市场插件的提示词'])
    contains(row(recipients('en'), 'DeepSeek'), [
      'prompts, material, practice plans, and records of self-built plugins and market plugins',
    ])
  })
})

describe('载明插件市场里别人能看到什么', () => {
  it('别人能看到的内容', () => {
    contains(paragraph(html('privacy', 'zh'), '插件市场里的内容别人也能看到'), [
      '名字、图标、简介和您填的作者名',
      '例句和什么时候用',
      '记录项目',
      '它的域名、功能的名字和说明',
      '能看到送审的全部内容，包括提示词和外部服务的完整地址',
    ])
    contains(
      paragraph(html('privacy', 'en'), 'What is in the plugin market can also be seen by others'),
      [
        'the name, icon, short description, and author name',
        'its example sentences and when it is used',
        'record fields',
        'its domain name and the names and descriptions of its functions',
        'including prompts and the full address of an external service',
      ],
    )
  })

  it('别人看不到的内容', () => {
    contains(paragraph(html('privacy', 'zh'), '插件市场里的内容别人也能看到'), [
      '页面上不显示您写给 AI 的提示词',
      '看不到您的邮箱、昵称、密钥和您自己的记录',
      '发给那个服务的密钥和内容除外',
      '页面上不显示是谁写的',
    ])
    contains(
      paragraph(html('privacy', 'en'), 'What is in the plugin market can also be seen by others'),
      [
        'The pages do not show the prompts you wrote for AI',
        'neither authors nor others get your email, nickname, key, or your own records from us',
        'the exception is the key and content sent to an external service you install',
        'the page does not show who wrote them',
      ],
    )
  })
})

describe('载明插件市场的规则和插件权利', () => {
  it('上架要求和审核', () => {
    contains(starting('terms', 'zh', '（八）插件市场里的插件'), ['审核只看内容是否合适'])
    contains(starting('terms', 'en', '(8) Plugins in the plugin market'), [
      'The review only looks at whether the content is appropriate',
    ])
    contains(starting('terms', 'zh', '（五）您申请把插件放进插件市场时'), [
      '不含广告、违法内容、他人的个人信息',
      '作者名不能冒充他人或官方',
      '发邮件到 support@curryxu.com 申诉',
    ])
    contains(starting('terms', 'en', '(5) When you apply to list a plugin'), [
      "no advertising, unlawful content, other people's personal information",
      'must not impersonate anyone',
      'appeal by emailing support@curryxu.com',
    ])
  })

  it('权利归属和注销以后', () => {
    contains(starting('terms', 'zh', '（五）您上架的插件，权利归您'), [
      '权利归您',
      '写给使用者看的内容（不含提示词）',
      '除此之外我们不使用它，也不转让给别人',
      '我们删除您写的提示词和说明',
    ])
    contains(starting('terms', 'en', '(5) You keep the rights in plugins you list'), [
      'You keep the rights in plugins you list',
      '(but not the prompts)',
      'we will not use them for anything else or transfer them to anyone else',
      'we delete the prompts and descriptions you wrote',
    ])
  })
})

// 以下是 V3.10 补的十处
describe('载明插件记录与健康信息：照市场插件的计划排好的任务', () => {
  it('卸载以后还在', () => {
    contains(html('privacy', 'zh'), ['以及带练习计划的自建插件和市场插件：照计划生成'])
    contains(html('privacy', 'en'), ['self-built plugins and market plugins with a practice plan:'])
  })
})

describe('载明有道云笔记的数据：笔记的编号', () => {
  it('发给 DeepSeek 的还有编号', () => {
    contains(starting('privacy', 'zh', '5.「有道云笔记」'), [
      '查到的笔记的编号、标题',
      '要读的那一篇的编号和前4000字',
    ])
    contains(starting('privacy', 'en', '5. Youdao Note:'), [
      'the note numbers, titles',
      'the number and the first 4,000 characters',
    ])
  })
})

describe('载明插件市场的数据：撤回或没通过以后', () => {
  it('还保存名字、图标、原因和用户编号', () => {
    expect(row(retention('zh'), '申请上架的插件：送审的内容')).toContain(
      '插件的名字、图标、没通过的原因和您的用户编号保存到您注销账号',
    )
    expect(row(retention('en'), 'Plugins submitted to the market: what you submitted')).toContain(
      "The plugin's name and icon, the reason for a rejection, and your user ID are kept until you delete your account",
    )
  })
})

describe('载明外部服务的数据：对方不再接受密钥', () => {
  it('密钥也会删除', () => {
    expect(row(retention('zh'), '有道云笔记的密钥')).toContain('对方不再接受它时也会删除')
    expect(row(retention('en'), 'Your Youdao Note key')).toContain(
      'also deleted when the other side no longer accepts it',
    )
  })
})

describe('载明复盘归类的数据：摘要和单独删任务', () => {
  it('摘要可能被猜出来，单独删任务时分类还在', () => {
    contains(paragraph(html('privacy', 'zh'), '（四）我的秘书的服务内容信息'), [
      '摘要不能直接读出名字，但简短的名字可能被猜出来',
    ])
    contains(paragraph(html('privacy', 'en'), '(4) mysecretary service content'), [
      'the digest cannot be read back directly, but a short name could be guessed',
    ])
    expect(row(retention('zh'), '聊天消息')).toContain('单独删掉一个任务时，它的归类结果不会跟着删')
    expect(row(retention('en'), 'Chat messages')).toContain(
      'Deleting a single task does not delete its category',
    )
  })
})

describe('载明有道云笔记的数据：运营公司', () => {
  it('接收方表和协议里的称呼', () => {
    expect(row(recipients('zh'), '网易')).toContain('运营方为杭州网易竹邮科技有限公司')
    expect(row(recipients('en'), 'NetEase')).toContain(
      'operated by Hangzhou NetEase Bamboo Mail Technology Co., Ltd.',
    )
    contains(html('terms', 'zh'), ['飞书、网易、印象笔记、您接入的外部服务'])
    contains(html('terms', 'en'), ['Feishu, NetEase, Yinxiang Biji, external services you connect'])
    for (const doc of all('zh')) lacks(doc, ['网易有道'])
    for (const doc of all('en')) lacks(doc, ['NetEase Youdao'])
  })
})

describe('载明外部服务的数据：扣点', () => {
  it('协议写明按 AI 的用量扣点', () => {
    contains(starting('terms', 'zh', '（一）本服务包括'), [
      '外部服务每次使用和试用按 AI 的用量扣点',
    ])
    contains(starting('terms', 'en', '(1) The Service includes'), [
      'external services charging points by AI usage each time you use or try one',
    ])
  })
})

describe('载明复盘归类的数据：协议里的敏感信息', () => {
  it('举例和隐私政策一致', () => {
    contains(starting('terms', 'zh', '（六）如您输入或记录的内容'), [
      '心理状况、家庭情况、财务状况',
    ])
    contains(starting('terms', 'en', '(6) If the content'), [
      'state of mind, family, financial status',
    ])
  })
})

describe('载明外部服务的数据：卸载时的停用记录', () => {
  it('和密钥一起删除', () => {
    contains(starting('privacy', 'zh', '6. 您自己接入的外部服务'), [
      '卸载时删除密钥和停用记录，其他设置保留到您删除插件',
    ])
    contains(starting('privacy', 'en', '6. External services you connect yourself'), [
      'uninstalling it deletes the key and the record of functions switched off, and the other settings are kept until you delete the plugin',
    ])
    expect(row(retention('zh'), '您接入的外部服务的设置')).toMatch(
      /其中停用的功能，卸载时就会删除$/,
    )
    expect(row(retention('en'), 'Settings of external services you connected')).toMatch(
      /the record of functions switched off is deleted when you uninstall it$/,
    )
  })

  it('从市场装的不记停用记录', () => {
    expect(starting('privacy', 'zh', '7. 插件市场')).not.toContain('停用记录')
    expect(starting('privacy', 'en', '7. Plugin market:')).not.toContain('switched off')
  })
})

describe('载明使用记录：用外部服务时记查还是改', () => {
  it('插件条', () => {
    contains(starting('privacy', 'zh', '4. 插件：'), ['用外部服务时，还记这次是查东西还是改东西'])
    contains(starting('privacy', 'en', '4. Plugins:'), [
      'when an external service is used, we also record whether it was to look something up or to change something',
    ])
  })
})

// 以下是 V3.11 的新增断言
const authorItem = privacyItem('博客作者：', 'Blog authors:')

describe('载明博客作者的数据：谁能写和审核后公开', () => {
  it('作者段', () => {
    bilingual(
      authorItem,
      [
        '登录后就可以在博客写文章；文章、笔名、主页地址和简介经我们审核通过后才公开',
        '只打开写作页面、还没开始写作的，我们不保存作者资料',
        '您没有公开的文章时，别人打不开您的作者主页',
      ],
      [
        'once you are logged in you can write on the blog',
        'become public only after we approve them',
        'we store no author record',
        'others cannot open your author page',
      ],
    )
  })

  it('产品表博客行', () => {
    expect(row(table(html('privacy', 'zh'), '产品'), '博客')).toContain(
      '用户写的文章经我们审核后才公开',
    )
    expect(row(table(html('privacy', 'en'), 'Product'), 'blog')).toContain(
      'posts by users become public only after we approve them',
    )
  })

  it('审核时保存什么', () => {
    bilingual(
      authorItem,
      [
        '审核状态、提交的时间、版本和编号，没通过或下架的，还保存我们写的原因',
        '修改后也要审核，通过之前别人看到的是原来的内容',
      ],
      [
        'its review status and the time, version, and number of the submission',
        'until they are approved, others keep seeing what was there before',
      ],
    )
  })
})

describe('载明博客内容谁能看到：用户文章的审核', () => {
  it('后台能看到什么', () => {
    bilingual(
      publication,
      [
        '审核的人只有我们',
        '公开之前，只有您自己和我们能看到您提交的内容和里面的图片',
        '您的笔名、主页地址和开始写作的日期（您开始写作以后就能看到）、提交的时间、您公开过的文章（包括已经下线的），以及您有没有被停用和停用的时间',
        '后台不显示您的邮箱和账号编号，也不显示您没提交的草稿、修改和图片',
        '没通过或下架的原因，只有您自己和我们能看到',
      ],
      [
        'are reviewed only by us',
        'only you and we can see what you submitted and the images in it',
        'your pen name, page address, and the date you started writing (from the time you start writing)',
        'The admin pages do not show your email or account number',
        'Only you and we can see why something was not approved or was taken down',
      ],
    )
  })

  it('提醒邮件里没有什么', () => {
    bilingual(
      publication,
      ['提醒邮件，里面不含标题、正文、笔名和您的账号信息'],
      ['contains no title, text, pen name, or account information'],
    )
  })
})

describe('载明博客的数据处理：外站图片', () => {
  it('两种文章里的外站图片', () => {
    contains(blogPart('zh'), [
      '我们自己写的文章里，可能有放在别的网站上的图片',
      '用户写的文章里，别的网站的图片只显示成链接',
    ])
    contains(blogPart('en'), [
      'Posts written by us may contain images hosted on other websites',
      'images on other websites are shown only as links',
    ])
  })
})

describe('载明博客的数据处理：邀请写作和举报文章的说法不再出现', () => {
  it('四份正文', () => {
    for (const doc of all('zh')) {
      lacks(doc, [
        '受邀',
        '由我们邀请',
        '文章发布前不经我们审核',
        '可以举报文章',
        '对文章的举报',
        '我们开始向博客发送注销通知以后',
        '文章的作者和我们的评论除外',
        '任务归到哪个目标',
      ])
    }
    for (const doc of all('en')) {
      lacks(doc, [
        'authors we invite',
        'by our invitation',
        'report posts',
        'reports of posts',
        'can report an article',
        'not reviewed by us before they are published',
        'once we start sending account deletion notices',
        'comments by the author of the article and by us',
        'which goal a task belongs to',
      ])
    }
  })
})

describe('载明有道云笔记的数据：选文件夹', () => {
  it('存什么和存多久', () => {
    contains(starting('privacy', 'zh', '5.「有道云笔记」'), [
      '您可以选笔记记到哪个文件夹',
      '只保存您选的那个文件夹的编号和名字',
      '我们会把这一篇挪到您选的文件夹',
    ])
    contains(starting('privacy', 'en', '5. Youdao Note:'), [
      'you can choose which folder your notes go into',
      'store only the number and name of the folder you chose',
      'we move that note into the folder you chose',
    ])
    contains(row(retention('zh'), '您选的有道云笔记文件夹'), [
      '保存到您选回默认、断开连接、卸载插件或注销账号',
    ])
    contains(
      row(retention('en'), 'The Youdao Note folder and the Yinxiang Biji notebook you chose'),
      ['Kept until you switch back to the default'],
    )
  })

  it('发给网易什么', () => {
    contains(row(recipients('zh'), '网易'), ['列出文件夹', '您选的文件夹的编号'])
    contains(row(recipients('en'), 'NetEase'), [
      'listing folders',
      'the number of the folder you chose',
    ])
  })
})

// 以下是 V3.12 的新增断言
const consolePage = privacyItem('管理页面：', 'Site management page:')

describe('载明管理页面能看到什么：谁能打开和用来做什么', () => {
  it('段落开头', () => {
    bilingual(
      consolePage,
      ['开放后，我们将用一个只有我们能打开、要通过两步验证的页面'],
      ['once it opens, we will use a page that only we can open, after two-step verification'],
    )
  })

  it('使用目的和法律依据', () => {
    bilingual(
      purposes,
      ['在管理页面上查看等待我们处理的事、用户和使用概况'],
      ['viewing what is waiting for us to handle and an overview of users and usage'],
    )
    bilingual(
      legalBases,
      ['在管理页面上了解有多少用户和他们怎么使用本服务'],
      ['understanding on the site management page how many users there are and how they use'],
    )
  })
})

describe('载明管理页面能看到什么：页面上能看到什么', () => {
  it('段落', () => {
    bilingual(
      consolePage,
      [
        '等待审核的文章、笔名和简介',
        '等待审核和被反映问题的插件',
        '等待处理的评论条数',
        '注册人数',
        '部分遮住的邮箱（@ 前面最多显示前一半，@ 后面完整显示）',
        '取最近一次登录或续期的时间，没有会话记录时查不到',
        '最近30天用了几天',
        '装了哪些内置插件和另外几个插件',
        '最近7天的每一步操作',
        '公开文章数和发布时间',
        '点赞和收藏的次数',
        '活跃人数、留存',
        '博客每天的阅读总数',
        '累计读得最多的公开文章',
      ],
      [
        'posts, pen names, and bios waiting for review',
        'plugins waiting for review or with reported problems',
        'the number of comments waiting for us',
        'the number of registered users',
        'at most the first half of the part before @ is shown',
        'the latest time you logged in or a session was renewed, and not available when there is no session record',
        'over the last 30 days, the number of days used',
        'which built-in plugins are installed and how many other plugins',
        'each action of the last 7 days',
        'the number of public posts and when they were published',
        'the numbers of likes and saves',
        'the number of active users, retention',
        'total views for each day',
        'the public posts with the most views in total',
      ],
    )
  })
})

describe('载明管理页面能看到什么：页面上看不到什么', () => {
  it('段落', () => {
    bilingual(
      consolePage,
      [
        '看不到：聊天内容、任务名字、笔记和插件里记的内容',
        '自建插件和市场插件的名字（送审或被反映问题、需要我们处理的除外）',
        '您读了哪篇文章、点赞和收藏了哪一篇、关注了谁',
        '完整的邮箱和密码',
      ],
      [
        'does not show: chat content, task names, notes, or what is recorded in plugins',
        'the names of self-built plugins and market plugins (except ones submitted for review or reported, which we need to handle)',
        'which posts you read, which ones you liked or saved, or whom you follow',
        'your full email address or password',
      ],
    )
  })
})

describe('载明博客互动的数据：全站每天的阅读总数', () => {
  it('阅读量段和保存期限表', () => {
    bilingual(
      privacyItem('阅读量：', 'View counts:'),
      ['开放后还将记全站每天的阅读总数，只有日期和次数，不含任何人的信息'],
      [
        'once this opens, it will also keep a total number of views for the whole site for each day, which is only a date and a count with no information about anyone',
      ],
    )
    bilingual(
      retentionRow('博客全站每天的阅读总数', 'Total blog views for the whole site'),
      ['开放后记录', '长期保留', '不含任何人的信息'],
      ['recorded once this opens', 'Kept long-term', 'containing no information about anyone'],
    )
  })
})

describe('载明使用记录：用运维命令查和在管理页面上看', () => {
  it('使用记录结尾段', () => {
    bilingual(
      usageClosing,
      [
        '我们用运维命令查看单个账号的使用记录时',
        '开放后，我们也将在第二条第（三）项所说的管理页面上查看使用记录',
        '全部用户的使用情况最多看最近90天',
        '最近30天的汇总和最近7天的每一步操作',
      ],
      [
        'use operations commands to look up the usage records of one account',
        'view usage records on the site management page described in Section 2(3)',
        'at most the last 90 days',
        'a summary of the last 30 days and each action of the last 7 days',
      ],
    )
  })
})

describe('载明使用记录：关掉使用数据统计后管理页面显示什么', () => {
  it('使用记录结尾段', () => {
    bilingual(
      usageClosing,
      ['管理页面上您在我的秘书里的使用情况（包括装了哪些插件）只显示「已关闭」'],
      [
        'how you use mysecretary (including which plugins you installed) is shown only as "turned off"',
      ],
    )
  })
})

describe('载明博客内容谁能看到：博客后台和管理页面是两回事', () => {
  it('第四条（二）', () => {
    bilingual(
      publication,
      ['博客后台和第二条第（三）项所说的管理页面是两回事，管理页面会显示部分遮住的邮箱'],
      [
        'admin pages are separate from the site management page described in Section 2(3), which does show your partly hidden email address',
      ],
    )
  })
})

// 以下是 V3.13 的新增断言
describe('载明印象笔记插件', () => {
  const item = (language: Language) =>
    starting('privacy', language, language === 'zh' ? '8.「印象笔记」' : '8. Yinxiang Biji')

  it('运营方和发给它什么', () => {
    contains(row(recipients('zh'), '印象笔记'), [
      '运营方为北京印象笔记科技有限公司',
      'app.yinxiang.com',
      '您的令牌',
      '笔记（标题和内容）',
      '搜索的词',
      '要读的笔记的编号',
      '您选的笔记本的编号',
      '从哪一天算起',
      '不含您在本服务的用户编号、昵称和邮箱',
      '中国境内',
    ])
    contains(row(recipients('en'), 'Yinxiang Biji'), [
      'operated by Beijing Yinxiang Biji Technology Co., Ltd.',
      'app.yinxiang.com',
      'Your token',
      'title and content',
      'search words',
      'the number of the note to read',
      'the number of the notebook you chose',
      'the date to start from',
      'not your user number, nickname, or email',
      'Mainland China',
    ])
  })

  it('发给 DeepSeek 什么', () => {
    contains(item('zh'), [
      '查到的笔记的编号、标题、每条内容的前200字和时间（最多10条）',
      '要读的那一篇的编号、标题和前4000字',
      '发送给 DeepSeek 用于回复',
    ])
    contains(item('en'), [
      'the note numbers, titles, the first 200 characters of each note, and the times (at most 10 notes)',
      'the number, title, and first 4,000 characters',
      'sent to DeepSeek',
    ])
    expect(row(recipients('zh'), 'DeepSeek')).toContain(
      '聊天里查到的飞书笔记、有道云笔记和印象笔记',
    )
    expect(row(recipients('en'), 'DeepSeek')).toContain(
      'Feishu, Youdao, and Yinxiang Biji notes looked up in chat',
    )
  })

  it('令牌怎样保存、何时删除和撤销', () => {
    contains(item('zh'), [
      '连得上才加密保存',
      '同时保存您同意连接的时间',
      '断开连接、卸载插件或注销账号时，我们删除保存的令牌和您选的笔记本',
      '不会通知印象笔记作废令牌',
      '会一次撤销您以前生成的全部令牌',
    ])
    contains(item('en'), [
      'store it in encrypted form only if the connection works',
      'store when you agreed to connect',
      'we delete the stored token and the notebook you chose',
      'do not tell Yinxiang Biji to cancel the token',
      'revokes all the tokens you generated before',
    ])
    contains(row(retention('zh'), '有道云笔记的密钥'), [
      '印象笔记的令牌',
      '对方不再接受它时也会删除',
    ])
    contains(row(retention('en'), 'Your Youdao Note key'), [
      'your Yinxiang Biji token',
      'no longer accepts it',
    ])
    expect(paragraph(html('privacy', 'zh'), '（五）安全措施')).toContain('印象笔记令牌')
    expect(paragraph(html('privacy', 'en'), '(5) Security measures')).toContain(
      'Yinxiang Biji tokens',
    )
  })

  it('不做什么和删不掉什么', () => {
    contains(item('zh'), [
      '只支持国内版',
      '我们不修改、不移动、不删除您的印象笔记',
      '不读取笔记里的图片和附件',
      '卸载插件或注销账号都不会删除它',
    ])
    contains(item('en'), [
      'the China edition of Evernote only',
      'We do not change, move, or delete your Yinxiang Biji notes',
      'do not read images or attachments',
      'neither uninstalling the plugin nor deleting your account removes it',
    ])
  })

  it('在哪里处理和协议里的同意', () => {
    expect(paragraph(html('privacy', 'zh'), '（二）跨境传输')).toContain(
      '发送给印象笔记，在中国境内处理',
    )
    expect(paragraph(html('privacy', 'en'), '(2) International transfers')).toContain(
      'sent to Yinxiang Biji and processed in mainland China',
    )
    contains(paragraph(html('terms', 'zh'), '「有道云笔记」和「印象笔记」也一样'), [
      '须遵守它们的服务条款',
    ])
    contains(paragraph(html('terms', 'en'), 'The same applies to Youdao Note and Yinxiang Biji'), [
      'subject to their terms of service',
    ])
    contains(starting('terms', 'zh', '（三）您连接飞书即同意'), [
      '连接有道云笔记、印象笔记',
      '加密保存您填的密钥或令牌',
    ])
    contains(starting('terms', 'en', '(3) By connecting Feishu'), [
      'By connecting Youdao Note or Yinxiang Biji',
      'the key or token you enter in encrypted form',
    ])
  })
})

// 以下是 V3.14 的新增断言
describe('载明博客关注作者的数据', () => {
  it('存什么和用来做什么', () => {
    startingContains([
      ['privacy', 'zh', '点赞、收藏、关注、评论和举报：', ['关注了哪些作者']],
      [
        'privacy',
        'en',
        'Likes, saved posts, follows, comments, and reports:',
        ['which authors you follow'],
      ],
      ['privacy', 'zh', '（一）提供服务', ['列出您关注的作者写的文章']],
      ['privacy', 'en', '(1) Providing the service', ['listing posts by the authors you follow']],
    ])
  })

  it('谁看得到', () => {
    bilingual(
      publication,
      [
        '关注了谁，在网站上只有您自己能看到',
        '作者看不到是谁关注的',
        '博客后台和管理页面也不显示',
        '我们不公开关注的人数',
      ],
      [
        'whom you follow can be seen on the site only by you',
        'authors cannot see who follows them',
        'the blog admin pages and the site management page do not show it either',
        'we do not publish the number of followers',
      ],
    )
  })

  it('存到什么时候和注销', () => {
    bilingual(
      retentionRow('您在博客关注的作者', 'Authors you follow on the blog'),
      [
        '您的账号编号、关注了哪位作者和关注的时间',
        '取消关注、在博客删除自己的数据或注销账号',
        '作者退出写作或注销账号时，对这位作者的关注也会删除',
      ],
      [
        'your account number, which author you follow, and when you followed them',
        'until you unfollow them, delete your data on the blog, or delete your account',
        'when an author stops writing or deletes their account, follows of that author are deleted as well',
      ],
    )
    expect(deletionClauses('zh')[0]).toContain('点赞、收藏、关注、评论和举报，以及别人对您的关注')
    expect(deletionClauses('en')[0]).toContain(
      "likes, saved posts, follows, comments, and reports, and other people's follows of you",
    )
  })

  it('登录凭证和访问日志', () => {
    contains(blogPart('zh'), [
      '点赞、收藏、关注、评论、举报和写文章需要登录',
      '有没有关注这位作者',
      '打开作者主页时也会问有没有关注',
      '打开「喜欢」页',
    ])
    contains(blogPart('en'), [
      'liking, saving, following, commenting, reporting, and writing posts require you to log in',
      'whether you follow its author',
      'an author page also asks whether you follow that author',
      'open the "Following" page',
    ])
    bilingual(
      privacyItem('阅读量：', 'View counts:'),
      [
        '哪位作者的主页',
        '这些请求的网址里不写是哪篇文章、哪位作者',
        '可能猜得出来',
        '分别保留30天和14天',
      ],
      [
        'which posts and author pages were opened',
        'do not name the post or the author',
        'may make it possible to guess',
        '30 and 14 days respectively',
      ],
    )
  })

  it('限流、自助途径和协议', () => {
    bilingual(logsAndLimits, ['点赞、收藏、关注、评论'], ['liking, saving, following'])
    bilingual(awsRow, ['博客的点赞、收藏、关注'], ['likes, saved posts, follows'])
    expect(row(table(html('privacy', 'zh'), '产品'), '博客')).toContain('关注作者（陆续开放）')
    expect(row(table(html('privacy', 'en'), 'Product'), 'blog')).toContain('follow authors')
    bilingual(selfService, ['取消关注'], ['unfollow authors'])
    bilingual(
      termsItem('（一）本服务包括', '(1) The Service includes'),
      ['关注作者'],
      ['following authors'],
    )
    bilingual(
      termsItem('（一）为向您提供本服务', '(1) To provide the Service'),
      ['收藏、关注、评论和举报'],
      ['your likes, saved posts, follows'],
    )
    bilingual(
      termsItem('（二）您可随时在 curryxu.com', '(2) You may delete your account'),
      ['收藏、关注、评论和举报'],
      ['likes, saved posts, follows'],
    )
  })
})

describe('载明作者的总阅读量公开', () => {
  it('公开说明里列出', () => {
    bilingual(
      publication,
      ['每位作者全部公开文章的总阅读量也公开'],
      ["so is each author's total number of views across their public posts"],
    )
  })

  it('不显示是谁看过', () => {
    bilingual(publication, ['但不显示是谁点的赞、谁看过'], ['not who liked or read it'])
  })
})

describe('载明备份里已删除数据的保留时间', () => {
  it('备份行和注销段落', () => {
    bilingual(
      retentionRow('数据库备份', 'Database backups'),
      ['每天一份，保留7天', '实际清除可能晚几天', '可能在备份中再保留约10天'],
      ['One a day, kept for 7 days', 'a few days late', 'about another 10 days'],
    )
    for (const clause of deletionClauses('zh')) contains(clause, ['备份可能再', '约10天'])
    for (const clause of deletionClauses('en')) contains(clause, ['about another 10 days'])
  })

  it('旧说法不再出现', () => {
    for (const doc of all('zh')) {
      lacks(doc, ['最长可能在备份中再保留7天', '备份最长再留7天', '备份最长再保留7天'])
    }
    for (const doc of all('en')) lacks(doc, ['for up to another 7 days'])
  })
})
