import type { Lang } from '../../lib/i18n'

type HomeContent = {
  hello: string
  role: string
  /** {years} 换成工作年限 */
  bio: string
  more: string
  findMeOn: string
  latestPosts: string
  /** 列的是另一种语言的文章时的注明 */
  otherLanguageNote: string
  comingSoon: string
  comingSoonHint: string
  aboutMe: string
  experienceTitle: string
  projectsTitle: string
  skillsTitle: string
  educationTitle: string
  certsTitle: string
  experience: string[]
  projects: { title: string; meta: string; text: string }[]
  /** [类别, 内容] */
  skills: [string, string][]
  certs: string[]
  education: string[]
}

export const content: Record<Lang, HomeContent> = {
  zh: {
    hello: '你好，我是 Curry',
    role: '解决方案架构师 · 上海',
    bio: '我设计又快又稳、成本也低的云上架构。从事技术开发和咨询超过 {years} 年，服务过银行、证券、保险、娱乐和工程行业的客户。',
    more: '更多介绍',
    findMeOn: '在这些平台找到我',
    latestPosts: '最近的文章',
    otherLanguageNote: '英文文章',
    comingSoon: '文章即将上线',
    comingSoonHint: '第一篇写好后，会出现在这里',
    aboutMe: '关于我',
    experienceTitle: '经历',
    projectsTitle: '项目经历',
    skillsTitle: '技能',
    educationTitle: '教育',
    certsTitle: '认证',
    experience: [
      '我做过 Web 开发、微服务、系统集成、数据分析和生成式 AI。熟悉 AWS，能把复杂的系统搬到云上，并让它稳定、省钱地运行。',
      '我也熟悉敏捷开发，在多个项目里担任过项目经理。',
    ],
    projects: [
      {
        title: '生成式 AI 问答平台',
        meta: '工程行业 · 架构师 · AWS',
        text: '用户上传文档后，可以直接就内容提问。平台还能结合市场行情和用户的持仓，回答理财方面的问题。功能做成插件，需要新能力时单独加上就行。整套方案用一个脚本就能部署到任何 AWS 环境。',
      },
      {
        title: '旧平台改造成 SaaS',
        meta: '工程行业 · 微服务架构师 · AWS',
        text: '帮客户把一套旧平台改造成 SaaS 平台。我和客户的架构师一起，按业务把系统拆成多层微服务，让各部分可以分开开发和上线，也投入了大量时间做迁移上云。平台现在已经在 AWS 上运行。',
      },
      {
        title: '大数据平台',
        meta: '娱乐行业 · 大数据架构师 · AWS',
        text: '大数据架构从方案设计到实施都由我负责。我也在业务团队和异地的开发团队之间做协调，把业务需求讲清楚，再落实成开发任务。',
      },
      {
        title: '银企对账系统',
        meta: '银行业 · 项目经理',
        text: '为银行开发对账系统，核对每家企业在银行的存款账户和企业自己的账目是否一致。我按客户的需求推进项目，负责计划、进度和交付。',
      },
      {
        title: '理赔系统集成',
        meta: '保险业 · 技术负责人',
        text: '把理赔系统和多个业务系统连接起来，核对数据，并实现续保流程。为此扩展了现有的集成组件，让它们更好用、更稳定。',
      },
    ],
    skills: [
      ['云平台', 'AWS、Azure'],
      ['编程', 'Python、Java、Node.js、Scala'],
      ['数据库', 'Oracle、MySQL、PostgreSQL'],
      ['数据分析', 'Hadoop、Spark'],
      ['DevOps', 'Kubernetes、Docker、CI/CD'],
      ['系统集成', 'MuleSoft'],
    ],
    certs: [
      'AWS 解决方案架构师（专业级）',
      'AWS DevOps 工程师（专业级）',
      'AWS 大数据（专项，2019 年）',
      'Azure AI 工程师（助理级）',
      'Azure 数据基础',
      'MuleSoft 开发者（一级）',
      'Scrum Master',
      'SAFe® Agilist',
      '系统集成项目管理工程师',
    ],
    education: ['山东交通学院，本科', '2007–2011'],
  },
  en: {
    hello: 'Hi, I’m Curry',
    role: 'Solution Architect · Shanghai, China',
    bio: 'I design cloud architectures that are fast, highly available and cost-efficient. In more than {years} years of development and consulting, I’ve worked with clients in banking, securities, insurance, entertainment and engineering.',
    more: 'More about me',
    findMeOn: 'Find me on',
    latestPosts: 'Latest posts',
    otherLanguageNote: 'Written in Chinese',
    comingSoon: 'Posts coming soon',
    comingSoonHint: 'The first one will show up here',
    aboutMe: 'About me',
    experienceTitle: 'Experience',
    projectsTitle: 'Projects',
    skillsTitle: 'Skills',
    educationTitle: 'Education',
    certsTitle: 'Certifications',
    experience: [
      'My work spans web development, microservices, system integration, data analytics and generative AI. I know AWS well, and I like moving complex systems to the cloud and keeping them reliable and affordable.',
      'I’m also at home in agile teams, and have led several projects as project manager.',
    ],
    projects: [
      {
        title: 'Generative AI Q&A platform',
        meta: 'Engineering · Architect · AWS',
        text: 'Users upload documents and ask questions about them. The platform can also use market data and a user’s own holdings to answer investment questions. New capabilities are added as plugins, and one script deploys the whole solution to any AWS environment.',
      },
      {
        title: 'Legacy platform to SaaS',
        meta: 'Engineering · Microservices Architect · AWS',
        text: 'Helped a client turn a legacy platform into a SaaS platform. Working with the client’s architects, I split the system into microservices by business layer, so each part could be built and released on its own, and put a lot of time into the cloud migration. The platform now runs on AWS.',
      },
      {
        title: 'Big data platform',
        meta: 'Entertainment · Big Data Architect · AWS',
        text: 'Responsible for the big data architecture, from solution design to implementation. I also coordinated between the onshore business team and the offshore developers, turning business needs into clear development work.',
      },
      {
        title: 'Bank reconciliation system',
        meta: 'Banking · Project Manager',
        text: 'Managed the development of a system that checks whether each corporate customer’s deposit account matches the company’s own books. I ran the project to the client’s requirements, covering planning, progress and delivery.',
      },
      {
        title: 'Claims system integration',
        meta: 'Insurance · Technical Lead',
        text: 'Connected a claims system with several business systems to verify data, and built the renewal process. Along the way I extended existing integration components to make them easier to use and more reliable.',
      },
    ],
    skills: [
      ['Cloud', 'AWS, Azure'],
      ['Languages', 'Python, Java, Node.js, Scala'],
      ['Databases', 'Oracle, MySQL, PostgreSQL'],
      ['Data', 'Hadoop, Spark'],
      ['DevOps', 'Kubernetes, Docker, CI/CD'],
      ['Integration', 'MuleSoft'],
    ],
    certs: [
      'AWS Solutions Architect – Professional',
      'AWS DevOps Engineer – Professional',
      'AWS Big Data – Specialty (2019)',
      'Azure AI Engineer Associate',
      'Azure Data Fundamentals',
      'MuleSoft Certified Developer – Level 1',
      'Certified Scrum Master',
      'Certified SAFe® Agilist',
      'System Integration Project Management Engineer (China)',
    ],
    education: ['Bachelor’s degree, Shandong Jiaotong University', '2007–2011'],
  },
}
