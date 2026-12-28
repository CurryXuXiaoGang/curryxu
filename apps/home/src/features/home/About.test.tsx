import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../lib/i18n'
import { HomePage } from '.'

function open(preferred: string) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([preferred])
  return render(
    <MemoryRouter>
      <I18nProvider>
        <HomePage />
      </I18nProvider>
    </MemoryRouter>,
  )
}

/** 「关于我」各部分的条数 */
function counts(names: Record<'about' | 'experience' | 'projects' | 'skills' | 'certs', string>) {
  const about = within(screen.getByRole('region', { name: names.about }))
  const experience = about.getByRole('heading', { level: 3, name: names.experience })
  const items = (name: string) => within(about.getByRole('list', { name })).getAllByRole('listitem')
  return {
    experience: experience.parentElement!.querySelectorAll('p').length,
    projects: items(names.projects).length,
    skills: within(
      about.getByRole('heading', { level: 3, name: names.skills }).parentElement!,
    ).getAllByRole('term').length,
    certs: items(names.certs).length,
  }
}

const EXPECTED = { experience: 2, projects: 5, skills: 6, certs: 9 }

afterEach(() => {
  vi.restoreAllMocks()
})

describe('最近的文章占位', () => {
  it('最近的文章占位 / 空状态', () => {
    open('zh-CN')
    const posts = within(screen.getByRole('region', { name: '最近的文章' }))
    expect(posts.getByRole('heading', { level: 2, name: '最近的文章' })).toBeInTheDocument()
    expect(posts.getByText('文章即将上线')).toBeInTheDocument()
    expect(posts.getByText('第一篇写好后，会出现在这里')).toBeInTheDocument()
    expect(posts.queryByRole('link')).toBeNull()
  })
})

describe('关于我', () => {
  it('关于我 / 中文内容', () => {
    open('zh-CN')
    expect(
      counts({
        about: '关于我',
        experience: '经历',
        projects: '项目经历',
        skills: '技能',
        certs: '认证',
      }),
    ).toEqual(EXPECTED)
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      '经历',
      '项目经历',
      '技能',
      '教育',
      '认证',
    ])
    expect(screen.getByText('AWS 大数据（专项，2019 年）')).toBeInTheDocument()
    const certs = within(screen.getByRole('region', { name: '关于我' }))
      .getByRole('list', { name: '认证' })
      .querySelectorAll('li')
    const texts = [...certs].map((li) => li.textContent)
    expect(texts.indexOf('Azure AI 工程师（助理级）')).toBe(texts.indexOf('Azure 数据基础') - 1)
    expect(screen.getByText('山东交通学院，本科')).toBeInTheDocument()
    expect(screen.getByText('2007–2011')).toBeInTheDocument()
  })

  it('关于我 / 英文内容与中文对应', () => {
    const { container } = open('en-US')
    expect(
      counts({
        about: 'About me',
        experience: 'Experience',
        projects: 'Projects',
        skills: 'Skills',
        certs: 'Certifications',
      }),
    ).toEqual(EXPECTED)
    expect(screen.getByText('AWS Big Data – Specialty (2019)')).toBeInTheDocument()
    const certs = within(screen.getByRole('region', { name: 'About me' }))
      .getByRole('list', { name: 'Certifications' })
      .querySelectorAll('li')
    const texts = [...certs].map((li) => li.textContent)
    expect(texts.indexOf('Azure AI Engineer Associate')).toBe(
      texts.indexOf('Azure Data Fundamentals') - 1,
    )
    // 公众号名字是账号本身的名称，任何语言下都照原样显示
    expect(container.textContent.replaceAll('小刚AI搭子', '')).not.toMatch(/\p{Script=Han}/u)
  })
})
